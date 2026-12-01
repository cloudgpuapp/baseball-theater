/**
 * B850 (#850): the workerd tests' Postgres (`pglite-server.ts`) runs one connection's
 * extended-protocol query whole. These check {@link keepQueriesWhole} in Node: the flag the
 * socket server's queue reads stays up from Parse to Sync, and a connection dropped mid-query
 * neither stalls the next one nor leaves it the dropped one's half-finished query. The two
 * connections interleaved inside workerd are `worker.workerd.test.ts`'s B850 test.
 */
import { connect } from "node:net";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import pg from "pg";
import {
	afterEach, describe, expect, it,
} from "vitest";
import { keepQueriesWhole } from "./pglite-server.js";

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
const sync = () => frame("S");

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

const open: { close(): Promise<unknown> }[] = [];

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
		const db = keepQueriesWhole(pglite);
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

	it("ends a dropped connection's open query when the server rolls back for it, so the next query runs (#850)", async () =>
	{
		const pglite = await PGlite.create();
		open.push(pglite);
		const db = keepQueriesWhole(pglite);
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

	it("serves the next connection when one closes in the middle of its query (#850)", async () =>
	{
		const pglite = await PGlite.create();
		open.push(pglite);
		const server = new PGLiteSocketServer({
			db: keepQueriesWhole(pglite),
			host: "127.0.0.1",
			port: 0,
			maxConnections: 4,
		});
		await server.start();
		open.push({
			close: () => server.stop(),
		});
		const port = Number(server.getServerConn().split(":").at(-1));

		// A bare connection starts up, parses and binds, waits for BindComplete, then hangs up.
		const dropped = connect({
			host: "127.0.0.1",
			port,
		});
		let received = new Uint8Array(0);
		const bound = new Promise<void>((resolve) =>
		{
			dropped.on("data", (chunk: Uint8Array) =>
			{
				received = new Uint8Array([...received, ...chunk]);
				if (received.at(-5) === "2".charCodeAt(0)) resolve(); // BindComplete is the last message so far
			});
		});
		const params = cstring("user").concat(cstring("postgres"), cstring("database"), cstring("postgres"), [0]);
		const startup = new Uint8Array(8 + params.length);
		new DataView(startup.buffer).setInt32(0, startup.length);
		new DataView(startup.buffer).setInt32(4, 196608);
		startup.set(params, 8);
		dropped.write(startup);
		dropped.write(new Uint8Array([...parse("select 1"), ...bind(), ...frame("H")]));
		await bound;
		dropped.destroy();

		const client = new pg.Client(`postgres://postgres:postgres@127.0.0.1:${port}/postgres`);
		await client.connect();
		open.push({
			close: () => client.end(),
		});
		expect((await client.query<{ n: number }>("select 4 as n")).rows).toEqual([{
			n: 4,
		}]);
	});
});
