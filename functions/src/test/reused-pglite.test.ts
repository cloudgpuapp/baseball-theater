/**
 * `reusedPglites` (S223): a database a test takes is, catalog for catalog, one a new open would give, whatever the
 * previous test left in it. The tests run in order: each "leaves" test dirties the databases it takes, and the test after
 * it takes the same ones back and compares them with newly opened ones. No single test can do both, since a test gets the
 * same database back only after `afterEach` ends its takes, so a "checks" test run without its "leaves" test (a `-t`
 * filter naming it alone) fails at once, naming the test to run first, rather than passing having compared nothing.
 */
import { PGlite } from "@electric-sql/pglite";
import {
	describe, expect, it,
} from "vitest";
import { migratedPglite } from "../adapters/postgres/migrate.js";
import type { ReusedPglite } from "./reused-pglite.js";
import { reusedPglites } from "./reused-pglite.js";

const reused = reusedPglites(2);

/**
 * Everything a test could have changed that a later one could see: roles, schemas (owner and grants), tables and
 * their columns, constraints, indexes, triggers, functions, sequences, temporary tables, each table's row count, the
 * migrations recorded, prepared statements and every setting's value in this session. Not read: where a sequence stands,
 * which differs by how the database was made (loading the snapshot moves each logged sequence on by Postgres's
 * prefetch of 32, a migration from nothing doesn't), so the "migrated" test checks the reset one's on its own; the
 * session's empty temporary namespaces, which outlive `DISCARD ALL` but hold nothing (`temporary` lists what they hold);
 * and plpgsql's settings, which appear once the language is first used in a session and are its defaults.
 */
async function fingerprint(pglite: PGlite): Promise<Record<string, unknown>>
{
	const rows = async (query: string) => (await pglite.query(query)).rows;
	const user = "n.nspname NOT LIKE 'pg\\_%' AND n.nspname <> 'information_schema'";
	const tables = await rows(`SELECT n.nspname AS schema, c.relname AS name FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE c.relkind = 'r' AND ${user} ORDER BY 1, 2`) as { schema: string;
		name: string; }[];
	const counts: Record<string, unknown> = {};
	for (const { schema, name } of tables) counts[`${schema}.${name}`] = (await rows(`SELECT count(*)::int AS n FROM "${schema}"."${name}"`))[0];
	const migrations = tables.some(({ schema, name }) => schema === "drizzle" && name === "__drizzle_migrations")
		? await rows("SELECT id, hash, created_at FROM drizzle.__drizzle_migrations ORDER BY id")
		: null;
	return {
		roles: await rows("SELECT rolname, rolsuper, rolinherit, rolcreaterole, rolcreatedb, rolcanlogin FROM pg_roles ORDER BY 1"),
		schemas: await rows("SELECT nspname, pg_get_userbyid(nspowner) AS owner, nspacl::text AS acl FROM pg_namespace WHERE nspname NOT LIKE 'pg\\_temp\\_%' AND nspname NOT LIKE 'pg\\_toast\\_temp\\_%' ORDER BY 1"),
		temporary: await rows("SELECT c.relname FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname LIKE 'pg\\_temp\\_%' ORDER BY 1"),
		columns: await rows("SELECT table_schema, table_name, column_name, data_type, is_nullable, column_default, is_generated FROM information_schema.columns WHERE table_schema NOT LIKE 'pg\\_%' AND table_schema <> 'information_schema' ORDER BY 1, 2, 3"),
		constraints: await rows(`SELECT n.nspname, conname, pg_get_constraintdef(o.oid) AS def FROM pg_constraint o JOIN pg_namespace n ON n.oid = o.connamespace WHERE ${user} ORDER BY 1, 2, 3`),
		indexes: await rows("SELECT schemaname, indexname, indexdef FROM pg_indexes WHERE schemaname NOT LIKE 'pg\\_%' AND schemaname <> 'information_schema' ORDER BY 1, 2"),
		triggers: await rows("SELECT tgname, tgrelid::regclass::text AS on FROM pg_trigger WHERE NOT tgisinternal ORDER BY 1, 2"),
		functions: await rows(`SELECT n.nspname, p.proname FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace WHERE ${user} ORDER BY 1, 2`),
		sequences: await rows("SELECT schemaname, sequencename FROM pg_sequences WHERE schemaname NOT LIKE 'pg\\_%' ORDER BY 1, 2"),
		tables: tables.map(({ schema, name }) => `${schema}.${name}`),
		counts,
		migrations,
		settings: await rows("SELECT name, setting FROM pg_settings WHERE name NOT LIKE 'plpgsql.%' ORDER BY 1"),
		prepared: await rows("SELECT name FROM pg_prepared_statements"),
	};
}

/** Leaves `pglite` changed in every way `fingerprint` reads, a transaction open and a role switched to last. */
async function dirty(pglite: PGlite, migrated: boolean): Promise<void>
{
	await pglite.exec(`
		${migrated
			? "ALTER TABLE public.games ADD COLUMN by_hand text; INSERT INTO public.deletion_log (uid, deleted_at) VALUES ('gone', 'then');"
			: "CREATE TABLE public.games (game_pk integer PRIMARY KEY, version integer NOT NULL); INSERT INTO public.games VALUES (1, 1);"}
		CREATE TABLE public.left_over (id serial PRIMARY KEY);
		INSERT INTO public.left_over DEFAULT VALUES;
		CREATE INDEX left_over_idx ON public.left_over (id);
		CREATE FUNCTION public.refuse() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'no'; END $$;
		CREATE TRIGGER refuse BEFORE DELETE ON public.games FOR EACH ROW EXECUTE FUNCTION public.refuse();
		CREATE SCHEMA staging_only;
		CREATE TABLE staging_only.notes (id integer);
		REVOKE USAGE ON SCHEMA public FROM PUBLIC;
		CREATE ROLE copier NOLOGIN;
		GRANT USAGE ON SCHEMA public TO copier;
		GRANT SELECT ON public.games TO copier;
		CREATE TEMP TABLE scratch (id integer);
		SET work_mem = '7MB';
		PREPARE left_prepared AS SELECT 1;
	`);
	await pglite.exec("BEGIN; SET ROLE copier;");
}

describe("reusedPglites (S223)", () =>
{
	let held: ReusedPglite[] = [];
	let heldBlank: PGlite | undefined;

	it("S223 leaves: a test changes both migrated databases it takes and leaves a transaction open as another role", async () =>
	{
		held = [await reused.migrated(), await reused.migrated()];
		expect(held[0]!.pglite).not.toBe(held[1]!.pglite);
		for (const { pglite } of held) await dirty(pglite, true);
	});

	it("S223 migrated: the next test gets the same databases back, each matching a newly opened migrated one", async () =>
	{
		expect(held, "runs after the 'S223 leaves' test, which dirties these databases").toHaveLength(2);
		const fresh = await fingerprint((await migratedPglite()).pglite);
		const again = [await reused.migrated(), await reused.migrated()];
		expect(again.map(({ pglite }) => pglite)).toEqual(held.map(({ pglite }) => pglite));
		for (const { pglite } of again) expect(await fingerprint(pglite)).toEqual(fresh);
		expect((fresh.migrations as unknown[]).length).toBeGreaterThan(0);
		// The migration record's sequence stands where a migration from nothing leaves it: at the last migration's id.
		for (const { pglite } of again)
		{
			const [position] = (await pglite.query<{ at: number;
				last: number; }>("SELECT (SELECT last_value FROM drizzle.__drizzle_migrations_id_seq)::int AS at, (SELECT max(id) FROM drizzle.__drizzle_migrations)::int AS last")).rows;
			expect(position!.at).toBe(position!.last);
		}
	});

	it("S223 leaves unmigrated: a test changes an unmigrated database it takes", async () =>
	{
		const { pglite } = await reused.unmigrated();
		heldBlank = pglite;
		await dirty(pglite, false);
	});

	it("S223 unmigrated: the next test's unmigrated database matches a new PGlite, with no table and no migration recorded", async () =>
	{
		const blank = new PGlite();
		const fresh = await fingerprint(blank);
		await blank.close();
		expect(heldBlank, "runs after the 'S223 leaves unmigrated' test, which dirties this database").toBeDefined();
		const { pglite } = await reused.unmigrated();
		expect(pglite).toBe(heldBlank);
		const reset = await fingerprint(pglite);
		expect(reset).toEqual(fresh);
		expect(reset.tables).toEqual([]);
		expect(reset.migrations).toBeNull();
	});

	it("S223 count: a test asking for more databases than the file shares fails, naming the count to raise", async () =>
	{
		await reused.unmigrated();
		await reused.migrated();
		await expect(reused.migrated()).rejects.toThrow("reusedPglites(2): this test asked for database 3; raise the count");
	});

	it("S223 count: a count below one or not a whole number is refused where it is written", () =>
	{
		for (const count of [0, -1, Number.NaN, 1.5]) expect(() => reusedPglites(count)).toThrow(`reusedPglites(${count}): the count must be a whole number of at least 1`);
	});
});
