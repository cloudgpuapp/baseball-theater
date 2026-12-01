/**
 * Global setup for the workerd tests (S51): the Worker's `HYPERDRIVE` binding needs a
 * Postgres to talk to, and CI has no Docker, so this serves a migrated PGlite over the
 * Postgres wire protocol on `PGLITE_PORT` (`@electric-sql/pglite-socket`) for the test run.
 * `vitest.workers.config.ts` points the binding there. PGlite is one connection underneath;
 * the server multiplexes the Worker's connections onto it, one whole query at a time
 * ({@link serveTestPglite}, B850).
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

/**
 * Type letters of the extended query protocol's messages (Parse, Bind, Describe, Execute, Close,
 * Flush) that leave a query open until its Sync. Every other letter ends the hold: Sync ends the
 * query, a simple Query (`Q`) or function call (`F`) is a whole query of its own, and startup,
 * password (`p`) and Terminate (`X`) come outside any query. A COPY's data messages (`d`, `c`, `f`)
 * would end it too; nothing these tests run sends one.
 */
const OPEN_QUERY_MESSAGES = new Set([..."PBDECH"].map((letter) => letter.charCodeAt(0)));

/** A Sync message, which ends an open extended-protocol query. */
const SYNC = new Uint8Array([0x53, 0, 0, 0, 4]);

/** How long a query may stay open with no message from its connection before {@link keepQueriesWhole} ends it. */
const STUCK_QUERY_MS = 5000;

/** What {@link keepQueriesWhole} hands back: the PGlite the socket server should see, and a stop for its timer. */
export interface WholeQueryPglite
{
	db: PGlite;
	/** Clears the stuck-query timer and keeps it from starting again; call before the server stops. */
	close(): void;
}

/**
 * `pglite` as the socket server should see it, so one connection's extended-protocol query runs
 * whole (B850). The server's queue runs every connection's messages one at a time, keeping one
 * connection's together only while `isInTransaction()` says so; between a Bind and its Describe,
 * another connection's message could run and drop the unnamed portal (Postgres error 34000, as
 * S114 AC 7 saw when its first call's background work held a second connection). So this also
 * reports "in a transaction" from a Parse, Bind, Describe, Execute, Close or Flush until the next
 * other message (a Sync), and the queue holds the others back until then.
 *
 * A connection that closes mid-query has the server `exec("ROLLBACK")` for it, which first ends
 * the query with a Sync. But the server skips that when the connection's first message is still
 * running as it closes (it hasn't yet recorded whose message ran last), and the query would stay
 * open with no one to finish it. So when a message leaves a query open, a timer starts, cleared by
 * the next message; after `idleMs` with none, it sends the Sync itself and calls `onQueryEnded`,
 * which must restart the server's queue ({@link serveTestPglite} does). A live connection that
 * paused longer than that mid-query would lose its query; no test does.
 *
 * Assumes the server reaches PGlite only through `isInTransaction`, `execProtocolRawStream` and
 * `exec` (true of pglite-socket 0.2.13's queue and its `clearTransactionIfNeeded`; the package is
 * pinned there); other members pass through. `pglite-server.test.ts` fails if an upgrade changes that.
 */
export function keepQueriesWhole(pglite: PGlite, options: { idleMs?: number;
	onQueryEnded?: () => void; } = {}): WholeQueryPglite
{
	const idleMs = options.idleMs ?? STUCK_QUERY_MS;
	let queryOpen = false;
	/** Bumped by every message, so a timer or a pending end can tell a newer message has run. */
	let generation = 0;
	let timer: ReturnType<typeof setTimeout> | undefined;
	let closed = false;

	const clearTimer = () =>
	{
		clearTimeout(timer);
		timer = undefined;
	};

	/** Ends the query left open by message `started`, unless a newer message or a close came first. */
	const endStuckQuery = async (started: number) =>
	{
		try
		{
			await pglite.runExclusive(async () =>
			{
				if (closed || generation !== started || !queryOpen) return;
				try
				{
					await pglite.execProtocolRaw(SYNC);
				}
				finally
				{
					// Lowered even if the Sync throws, and the queue poked whenever it is, so
					// connections waiting on the flag are served either way.
					queryOpen = false;
					options.onQueryEnded?.();
				}
			});
		}
		catch
		{
			// PGlite closed under it or the Sync failed: the flag is down (or never was up), so nothing waits.
		}
	};

	/** Starts the timer once message `started` has finished, if it left a query open and nothing newer has run. */
	const arm = (started: number) =>
	{
		if (closed || generation !== started || !queryOpen) return;
		timer = setTimeout(() => void endStuckQuery(started), idleMs);
		timer.unref();
	};

	const db = new Proxy(pglite, {
		get(target, key)
		{
			if (key === "isInTransaction") return () => queryOpen || target.isInTransaction();
			if (key === "execProtocolRawStream")
			{
				return (message: Uint8Array, streamOptions: Parameters<PGlite["execProtocolRawStream"]>[1]) =>
				{
					clearTimer();
					const started = ++generation;
					queryOpen = OPEN_QUERY_MESSAGES.has(message[0] ?? 0);
					// Armed when the message settles, before the queue's await returns, so a long
					// Execute is never ended while it runs.
					return target.execProtocolRawStream(message, streamOptions).finally(() => arm(started));
				};
			}
			if (key === "exec")
			{
				return async (...args: Parameters<PGlite["exec"]>) =>
				{
					clearTimer();
					generation++;
					if (queryOpen)
					{
						// Belt and braces: the simple query `exec` runs replaces the unnamed portal anyway,
						// but a Sync is how the protocol ends an extended query.
						try
						{
							await target.runExclusive(() => target.execProtocolRaw(SYNC));
						}
						finally
						{
							queryOpen = false;
						}
					}
					return target.exec(...args);
				};
			}
			// Everything else goes straight to the PGlite, with methods bound to it, so its own
			// state is read from the PGlite and not from this proxy.
			const value: unknown = Reflect.get(target, key, target);
			return typeof value === "function" ? value.bind(target) : value;
		},
	});

	return {
		db,
		close: () =>
		{
			closed = true;
			clearTimer();
		},
	};
}

/** A running {@link serveTestPglite}: the port it listens on and its stop (the PGlite stays open). */
export interface TestPgliteServer
{
	port: number;
	stop(): Promise<void>;
}

/**
 * Serves `pglite` over the Postgres wire protocol through {@link keepQueriesWhole}, wiring its
 * stuck-query end to restart the server's queue: connections already waiting behind the ended
 * query are queued, and pglite-socket 0.2.13 runs its queue only when a message arrives, so this
 * calls its private `queryQueue.processQueue()` (which guards against running twice). Port 0
 * picks a free port, which `port` reports.
 */
export async function serveTestPglite(pglite: PGlite, options: { port: number;
	host?: string;
	maxConnections?: number;
	idleMs?: number; }): Promise<TestPgliteServer>
{
	const wholeQueries = keepQueriesWhole(pglite, {
		idleMs: options.idleMs,
		onQueryEnded: () =>
		{
			const queue = (server as unknown as { queryQueue: { processQueue(): Promise<void> } }).queryQueue;
			void queue.processQueue().catch(() => undefined);
		},
	});
	const server = new PGLiteSocketServer({
		db: wholeQueries.db,
		host: options.host ?? "127.0.0.1",
		port: options.port,
		maxConnections: options.maxConnections ?? 16,
	});
	await server.start();
	return {
		port: Number(server.getServerConn().split(":").at(-1)),
		stop: async () =>
		{
			wholeQueries.close();
			await server.stop();
		},
	};
}

export default async function setup(project: TestProject): Promise<() => Promise<void>>
{
	const port = project.config.provide?.pglitePort ?? PGLITE_PORT;
	process.on("uncaughtException", ignoreClientResets);
	const { pglite } = await migratedPglite();
	const server = await serveTestPglite(pglite, {
		port,
	});
	return async () =>
	{
		await server.stop();
		// The listener stays: stopping the server resets the sockets still open.
		await pglite.close();
	};
}
