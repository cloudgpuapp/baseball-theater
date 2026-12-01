/**
 * B850 (#850): the workerd tests' Postgres (`pglite-server.ts`) runs one connection's
 * extended-protocol query whole. These check {@link keepQueriesWhole} and {@link serveTestPglite}
 * in Node: the flag the socket server's queue reads stays up from Parse to Sync, a connection
 * dropped mid-query never stalls the next one (even when it drops while its first message is still
 * running), and nothing runs into a pglite-socket upgrade unnoticed. The two connections
 * interleaved inside workerd are `worker.workerd.test.ts`'s B850 test.
 */
import { connect } from "node:net";
import type { Socket } from "node:net";
import { PGlite } from "@electric-sql/pglite";
import pg from "pg";
import {
	afterEach, describe, expect, it,
} from "vitest";
import { keepQueriesWhole, serveTestPglite } from "./pglite-server.js";

/** One frontend message: type letter, length (itself included), body. */
function frame(type: string, body: number[] = []): Uint8Array
{
	const out = new Uint8Array(5 + body.length);
	out[0] = type.charCodeAt(0);
	new DataView(out.buffer).setInt32(1, 4 + body.length);
	out.set(body, 5);
	return out;
}

/** `text` as a null-terminated string's bytes. */
const cstring = (text: string): number[] => [...new TextEncoder().encode(`${text}\0`)];

const parse = (sql: string) => frame("P", [...cstring(""), ...cstring(sql), 0, 0]);
const bind = () => frame("B", [...cstring(""), ...cstring(""), 0, 0, 0, 0, 0, 0]);
const execute = () => frame("E", [...cstring(""), 0, 0, 0, 0]);
const sync = () => frame("S");
const query = (sql: string) => frame("Q", cstring(sql));

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Runs one frontend message through `db` as the socket server's queue does, returning the reply's message types. */
async function run(db: PGlite, message: Uint8Array): Promise<string>
{
	let reply = "";
	await db.execProtocolRawStream(message, {
		onRawData: (data) =>
		{
			for (let at = 0; at + 5 <= data.length; at += 1 + new DataView(data.buffer, data.byteOffset + at).getInt32(1)) reply += String.fromCharCode(data[at]!);
		},
	});
	return reply;
}

/** Closed after each test, last opened first (sockets, then clients, the server, the PGlite). */
const open: { close(): Promise<unknown> | void }[] = [];

/** A bare wire-protocol connection: started up (trust auth), its backend messages' types collected in order. */
interface RawConnection
{
	socket: Socket;
	send(...messages: Uint8Array[]): void;
	/** Resolves once a message of `type` arrives after the last one this returned for. */
	next(type: string): Promise<void>;
}

function rawConnection(port: number): RawConnection
{
	const socket = connect({
		host: "127.0.0.1",
		port,
	});
	open.push({
		close: () => void socket.destroy(),
	});
	socket.on("error", () => undefined);
	let buffered = new Uint8Array(0);
	const types: string[] = [];
	let seen = 0;
	let arrived = () => undefined as void;
	socket.on("data", (chunk: Uint8Array) =>
	{
		buffered = new Uint8Array([...buffered, ...chunk]);
		while (buffered.length >= 5 && buffered.length >= 1 + new DataView(buffered.buffer).getInt32(1))
		{
			types.push(String.fromCharCode(buffered[0]!));
			buffered = buffered.slice(1 + new DataView(buffered.buffer).getInt32(1));
		}
		arrived();
	});
	const params = [...cstring("user"), ...cstring("postgres"), ...cstring("database"), ...cstring("postgres"), 0];
	const startup = new Uint8Array(8 + params.length);
	new DataView(startup.buffer).setInt32(0, startup.length);
	new DataView(startup.buffer).setInt32(4, 196608);
	startup.set(params, 8);
	socket.write(startup);
	return {
		socket,
		send: (...messages) => void socket.write(new Uint8Array(messages.flatMap((message) => [...message]))),
		next: async (type) =>
		{
			for (;;)
			{
				const at = types.indexOf(type, seen);
				if (at >= 0)
				{
					seen = at + 1;
					return;
				}
				await new Promise<void>((resolve) =>
				{
					arrived = resolve;
				});
			}
		},
	};
}

afterEach(async () =>
{
	for (const item of open.splice(0).reverse()) await item.close();
});

describe("keepQueriesWhole (B850)", () =>
{
	it("reports a query open from Parse through Bind until its Sync, and only then lets it go (#850)", async () =>
	{
		const pglite = await PGlite.create();
		open.push(pglite);
		const { db } = keepQueriesWhole(pglite);
		expect(db.isInTransaction()).toBe(false);
		expect(await run(db, parse("select 1"))).toBe("1");
		expect(db.isInTransaction()).toBe(true);
		expect(await run(db, bind())).toBe("2");
		expect(db.isInTransaction()).toBe(true);
		expect(await run(db, sync())).toContain("Z");
		expect(db.isInTransaction()).toBe(false);
		// Every other member passes through to the PGlite itself.
		expect((await db.query<{ n: number }>("select 2 as n")).rows).toEqual([{
			n: 2,
		}]);
	});

	it("ends an open query when `exec('ROLLBACK')` is called, as the server does for a dropped connection, so the next query runs (#850)", async () =>
	{
		const pglite = await PGlite.create();
		open.push(pglite);
		const { db } = keepQueriesWhole(pglite);
		// A connection that parsed and bound, then hung up: the server's queue would wait for it
		// for good while the flag stayed up, so the ROLLBACK the server sends for it must drop it.
		expect(await run(db, parse("select 1"))).toBe("1");
		expect(await run(db, bind())).toBe("2");
		expect(db.isInTransaction()).toBe(true);
		await db.exec("ROLLBACK");
		expect(db.isInTransaction()).toBe(false);
		expect((await db.query<{ n: number }>("select 3 as n")).rows).toEqual([{
			n: 3,
		}]);
	});

	it("smoke: serves the next connection after one hangs up after BindComplete (#850)", async () =>
	{
		const pglite = await PGlite.create();
		open.push(pglite);
		const server = await serveTestPglite(pglite, {
			port: 0,
			maxConnections: 4,
		});
		open.push({
			close: () => server.stop(),
		});
		const dropped = rawConnection(server.port);
		await dropped.next("Z");
		dropped.send(parse("select 1"), bind(), frame("H"));
		await dropped.next("2");
		dropped.socket.destroy();

		const client = new pg.Client(`postgres://postgres:postgres@127.0.0.1:${server.port}/postgres`);
		await client.connect();
		open.push({
			close: () => client.end(),
		});
		expect((await client.query<{ n: number }>("select 4 as n")).rows).toEqual([{
			n: 4,
		}]);
	});

	it("serves a waiting connection after one drops while its first message still runs (#850)", async () =>
	{
		const pglite = await PGlite.create();
		open.push(pglite);
		const server = await serveTestPglite(pglite, {
			port: 0,
			maxConnections: 4,
			idleMs: 200,
		});
		open.push({
			close: () => server.stop(),
		});
		const dropped = rawConnection(server.port);
		await dropped.next("Z");
		// Another connection's message runs last, so the server won't roll back for the dropped one.
		const client = new pg.Client(`postgres://postgres:postgres@127.0.0.1:${server.port}/postgres`);
		await client.connect();
		open.push({
			close: () => client.end(),
		});
		await client.query("select 1");

		// Hold PGlite so the dropped connection's Parse is taken off the queue but can't run yet,
		// then hang up while it waits: it finishes after the connection is gone, flag up.
		let release = () => undefined as void;
		const held = pglite.runExclusive(() => new Promise<void>((resolve) =>
		{
			release = resolve;
		}));
		try
		{
			dropped.send(parse("select 1"), bind(), execute(), sync());
			await sleep(100);
			dropped.socket.destroy();
			await sleep(50);
		}
		finally
		{
			release();
			await held;
		}

		const waiting = rawConnection(server.port);
		const served = (async () =>
		{
			await waiting.next("Z");
			waiting.send(query("select 2"));
			await waiting.next("Z");
			return "served";
		})();
		expect(await Promise.race([served, sleep(3000).then(() => "still waiting")])).toBe("served");
	});
});
