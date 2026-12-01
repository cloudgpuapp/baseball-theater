/**
 * Global setup for the workerd tests (S51): the Worker's `HYPERDRIVE` binding needs a
 * Postgres to talk to, and CI has no Docker, so this serves a migrated PGlite over the
 * Postgres wire protocol on `PGLITE_PORT` (`@electric-sql/pglite-socket`) for the test run.
 * `vitest.workers.config.ts` points the binding there. PGlite is one connection underneath;
 * the server multiplexes the Worker's connections onto it, one whole query at a time
 * ({@link keepQueriesWhole}, B850).
 */
import type { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import type { TestProject } from "vitest/node";
import { migratedPglite } from "../adapters/postgres/migrate.js";

declare module "vitest"
{
	interface ProvidedContext
	{
		/** The port the config chose ({@link PGLITE_PORT}), handed to {@link setup}. */
		pglitePort: number;
	}
}

/**
 * Where the workerd tests' Postgres listens. `PGLITE_PORT` from the environment (a worktree's
 * `.env.worktree`, S156) moves it, so two checkouts' `pnpm verify` can run at once; without it,
 * or set but empty, 54329 (an empty value would otherwise be port 0). Read where `vitest.workers.config.ts` imports this, which sees the environment; the pool
 * runs this file's {@link setup} with an empty `process.env`, so the config passes the value on
 * (`provide.pglitePort`) and setup listens where the binding points.
 */
export const PGLITE_PORT = Number(process.env.PGLITE_PORT || 54329);

/**
 * The server drops its socket's error listener once a connection is done, so a Worker
 * connection reset after that (workerd ends sockets abruptly) would surface as an uncaught
 * ECONNRESET (or EPIPE, writing to it) and end the test run. Those are a client hanging up;
 * anything else still throws.
 */
function ignoreClientResets(error: NodeJS.ErrnoException): void
{
	if (error.code !== "ECONNRESET" && error.code !== "EPIPE") throw error;
}

/** Type letters of the extended query protocol's messages (Parse, Bind, Describe, Execute, Close, Flush) that leave a query open until its Sync. */
const OPEN_QUERY_MESSAGES = new Set([..."PBDECH"].map((letter) => letter.charCodeAt(0)));

/** A Sync message, which ends an open extended-protocol query. */
const SYNC = new Uint8Array([0x53, 0, 0, 0, 4]);

/**
 * `pglite` as the socket server should see it, so one connection's extended-protocol query runs
 * whole (B850). The server's queue runs every connection's messages one at a time, keeping one
 * connection's together only while `isInTransaction()` says so; between a Bind and its Describe,
 * another connection's message could run and drop the unnamed portal (Postgres error 34000, as
 * S114 AC 7 saw when its first call's background work held a second connection). So this also
 * reports "in a transaction" from a Parse, Bind, Describe, Execute, Close or Flush until the next
 * other message (a Sync), and the queue holds the others back until then. A connection that closes
 * mid-query has the server `exec("ROLLBACK")` for it; that first ends the query with a Sync, so the
 * next connection never inherits it. Assumes the server reaches PGlite only through these methods.
 */
export function keepQueriesWhole(pglite: PGlite): PGlite
{
	let queryOpen = false;
	return new Proxy(pglite, {
		get(target, key)
		{
			if (key === "isInTransaction") return () => queryOpen || target.isInTransaction();
			if (key === "execProtocolRawStream")
			{
				return (message: Uint8Array, options: Parameters<PGlite["execProtocolRawStream"]>[1]) =>
				{
					queryOpen = OPEN_QUERY_MESSAGES.has(message[0] ?? 0);
					return target.execProtocolRawStream(message, options);
				};
			}
			if (key === "exec")
			{
				return async (...args: Parameters<PGlite["exec"]>) =>
				{
					if (queryOpen) await target.runExclusive(() => target.execProtocolRaw(SYNC));
					queryOpen = false;
					return target.exec(...args);
				};
			}
			const value: unknown = Reflect.get(target, key, target);
			return typeof value === "function" ? value.bind(target) : value;
		},
	});
}

export default async function setup(project: TestProject): Promise<() => Promise<void>>
{
	const port = project.config.provide?.pglitePort ?? PGLITE_PORT;
	process.on("uncaughtException", ignoreClientResets);
	const { pglite } = await migratedPglite();
	const server = new PGLiteSocketServer({
		db: keepQueriesWhole(pglite),
		host: "127.0.0.1",
		port,
		maxConnections: 16,
	});
	await server.start();
	return async () =>
	{
		await server.stop();
		// The listener stays: stopping the server resets the sockets still open.
		await pglite.close();
	};
}
