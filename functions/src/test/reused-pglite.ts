/**
 * Migrated PGlite databases a test file shares across its tests, put back to the state a new one starts in each time a
 * test takes one (S223). Opening a database costs ~0.4–0.6 s (the WebAssembly Postgres starting and loading the
 * migrated snapshot, `pglite-snapshot.ts`), and a bare `new PGlite()` ~1.9 s (it runs initdb); putting one back costs
 * ~0.08 s, so a file that opened one or two per test spends most of its time opening them.
 *
 * What is shared: `count` databases, each opened once by `migratedPglite` in the file's `beforeAll` (so
 * `use-pglite-snapshot.ts` closes them after the file's own `afterAll`). What each test resets: every database it takes,
 * as it takes it, which is how no state leaks between tests: whatever the previous holder left (rows, tables, columns,
 * triggers, functions, schemas, roles, grants, a `SET ROLE` or other session setting, an open or failed transaction,
 * prepared statements, temporary tables) is gone before the next test sees the database, because the reset rolls back
 * any transaction, runs `DISCARD ALL`, drops every role but the cluster's own and every schema but Postgres's own, and
 * recreates `public` as initdb leaves it (owned by `pg_database_owner`, usable by everyone). `migrated()` then runs the
 * committed migrations into it, as `migratedPglite` runs them (over its snapshot); `unmigrated()` leaves it empty, as a
 * fresh `new PGlite()` is. `reused-pglite.test.ts` compares both with a newly opened database, catalog for catalog. One
 * difference no test reads: a reset database's migration record sequence stands at its last id, as a migration from
 * nothing leaves it, where a database loaded from the snapshot has it 32 further on (Postgres's sequence prefetch).
 *
 * Within one test each call hands out a different database (the first, then the second, …), and the count resets after
 * each test, so a file asks for at most `count` at once. Never close one: the next test reuses it.
 */
import type { PGlite } from "@electric-sql/pglite";
import { migrate as migratePglite } from "drizzle-orm/pglite/migrator";
import { afterEach, beforeAll } from "vitest";
import { MIGRATIONS_FOLDER, migratedPglite } from "../adapters/postgres/migrate.js";
import type { PostgresDb } from "../adapters/postgres/repos.js";

/** One shared database: the Drizzle handle tests pass to the code, and the PGlite under it. */
export type ReusedPglite = { db: PostgresDb;
	pglite: PGlite; };

/** The databases of one test file; each call hands the current test another one, reset. */
export type ReusedPglites = {
	/** A database as `migratedPglite` hands one out: every committed migration run, no rows. */
	migrated(): Promise<ReusedPglite>;
	/** A database as a new `new PGlite()` is: no tables, no migration recorded, `public` empty. */
	unmigrated(): Promise<ReusedPglite>;
};

/**
 * Drops everything a test can have added to `pglite`, leaving it as initdb does: no role but the cluster's own, no
 * schema but Postgres's own and an empty `public` with initdb's owner and grant, default session settings, no
 * transaction. `ROLLBACK` first, since `DISCARD ALL` can't run inside a transaction (it is silent when none is open).
 * Not reset: state the database holds outside its schemas (`ALTER DATABASE`/`ALTER ROLE … SET` on the cluster's own role,
 * publications, large objects, event triggers, extensions in `pg_catalog`). No test uses any today; one that does adds
 * its cleanup here and a field to `reused-pglite.test.ts`'s `fingerprint`.
 */
async function emptied(pglite: PGlite): Promise<void>
{
	await pglite.exec("ROLLBACK");
	await pglite.exec("DISCARD ALL");
	await pglite.exec(`DO $$
		DECLARE item record;
		BEGIN
			FOR item IN SELECT rolname FROM pg_roles WHERE rolname NOT LIKE 'pg\\_%' AND rolname <> current_user LOOP
				EXECUTE format('DROP OWNED BY %I CASCADE', item.rolname);
				EXECUTE format('DROP ROLE %I', item.rolname);
			END LOOP;
			FOR item IN SELECT nspname FROM pg_namespace WHERE nspname NOT LIKE 'pg\\_%' AND nspname <> 'information_schema' LOOP
				EXECUTE format('DROP SCHEMA %I CASCADE', item.nspname);
			END LOOP;
		END $$;
		CREATE SCHEMA public AUTHORIZATION pg_database_owner;
		GRANT USAGE ON SCHEMA public TO PUBLIC;`);
}

/**
 * `count` databases shared by the calling test file (call it at the file's top level, where its `beforeAll` and
 * `afterEach` apply to every test). A test asking for more than `count` fails with the count to raise; a `count` below
 * one or not a whole number throws here, so the file fails as it is collected rather than at a later take.
 */
export function reusedPglites(count: number): ReusedPglites
{
	if (!Number.isInteger(count) || count < 1) throw new Error(`reusedPglites(${count}): the count must be a whole number of at least 1`);
	const pool: ReusedPglite[] = [];
	let taken = 0;

	beforeAll(async () =>
	{
		for (let i = 0; i < count; i++) pool.push(await migratedPglite());
	});

	// A test that times out with work still running can go on using a database after this, alongside the next test that
	// takes it; that only ever follows a test already failed, and the next take resets the database again.
	afterEach(() =>
	{
		taken = 0;
	});

	async function take(migrated: boolean): Promise<ReusedPglite>
	{
		const member = pool[taken];
		if (!member) throw new Error(`reusedPglites(${count}): this test asked for database ${taken + 1}; raise the count`);
		taken++;
		await emptied(member.pglite);
		if (migrated)
		{
			await migratePglite(member.db as Parameters<typeof migratePglite>[0], {
				migrationsFolder: MIGRATIONS_FOLDER,
			});
		}
		return member;
	}

	return {
		migrated: () => take(true),
		unmigrated: () => take(false),
	};
}
