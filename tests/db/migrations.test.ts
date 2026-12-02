import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { EVENT_KINDS } from "../../apps/server/src/contracts";

const MIGRATIONS_DIR = resolve(process.cwd(), "db/neon/migrations");

describe("Neon migrations integrity and role contract", () => {
  const files = readdirSync(MIGRATIONS_DIR)
    .filter((file) => file.endsWith(".sql"))
    .sort();

  it("has sequential unique numeric prefixes from 0000 to 0010", () => {
    expect(files).toEqual([
      "0000_database_roles.sql",
      "0001_event_ledger_foundation.sql",
      "0002_payload_event_contract.sql",
      "0003_atomic_event_append.sql",
      "0004_record_removal_events.sql",
      "0005_atomic_batch_and_event_contract.sql",
      "0006_expand_atomic_batch_limit.sql",
      "0007_hide_reviewed_duplicate_candidates.sql",
      "0008_cash_only_and_period_integrity.sql",
      "0009_correction_source_link_open_periods.sql",
      "0010_seed_default_store.sql",
    ]);
  });

  it("removes all references to deprecated role toko_sakala_worker", () => {
    for (const file of files) {
      const sql = readFileSync(resolve(MIGRATIONS_DIR, file), "utf8");
      expect(sql).not.toContain("toko_sakala_worker");
    }
  });

  it("creates restricted role toko_sakala_api in 0000 without embedded passwords or admin privileges", () => {
    const raw = readFileSync(resolve(MIGRATIONS_DIR, "0000_database_roles.sql"), "utf8");
    const sql = raw.replace(/--.*$/gm, "");
    expect(sql).toContain("CREATE ROLE toko_sakala_api");
    expect(sql).toContain("NOSUPERUSER");
    expect(sql).toContain("NOCREATEDB");
    expect(sql).toContain("NOCREATEROLE");
    expect(sql).not.toMatch(/\bPASSWORD\b/i);
    expect(sql).not.toMatch(/(?<!NO)SUPERUSER/i);
  });

  it("grants only least-privilege USAGE, SELECT, and EXECUTE to toko_sakala_api", () => {
    const foundation = readFileSync(resolve(MIGRATIONS_DIR, "0001_event_ledger_foundation.sql"), "utf8");
    const appendSingle = readFileSync(resolve(MIGRATIONS_DIR, "0003_atomic_event_append.sql"), "utf8");
    const appendBatch = readFileSync(resolve(MIGRATIONS_DIR, "0006_expand_atomic_batch_limit.sql"), "utf8");

    expect(foundation).toContain("GRANT USAGE ON SCHEMA toko_sakala TO toko_sakala_api;");
    expect(foundation).toContain("GRANT SELECT ON TABLE toko_sakala.stores TO toko_sakala_api;");
    expect(foundation).toContain("GRANT SELECT ON TABLE toko_sakala.events TO toko_sakala_api;");
    expect(foundation).not.toMatch(/GRANT\s+(INSERT|UPDATE|DELETE|ALL)\b.*TO\s+toko_sakala_api/i);

    expect(appendSingle).toContain("SECURITY DEFINER");
    expect(appendSingle).toContain("GRANT EXECUTE ON FUNCTION toko_sakala.append_event");
    expect(appendSingle).toContain("TO toko_sakala_api;");

    expect(appendBatch).toContain("SECURITY DEFINER");
    expect(appendBatch).toContain("GRANT EXECUTE ON FUNCTION toko_sakala.append_events_batch");
    expect(appendBatch).toContain("TO toko_sakala_api;");
  });

  it("keeps cash-only event kinds aligned with backend EventInputSchema", () => {
    const sql = readFileSync(resolve(MIGRATIONS_DIR, "0008_cash_only_and_period_integrity.sql"), "utf8");
    for (const kind of EVENT_KINDS) {
      expect(sql).toContain(`'${kind}'`);
    }
    expect(sql).not.toContain("'non_cash_sale'");
  });

  it("seeds canonical store toko-sakala-main idempotently without synthetic events", () => {
    const seed = readFileSync(resolve(MIGRATIONS_DIR, "0010_seed_default_store.sql"), "utf8");
    expect(seed).toContain("INSERT INTO toko_sakala.stores");
    expect(seed).toContain("'toko-sakala-main'");
    expect(seed).toContain("'TOKO SAKALA'");
    expect(seed).toContain("'Asia/Jakarta'");
    expect(seed).toContain("ON CONFLICT (store_key) DO NOTHING");
    expect(seed).not.toContain("toko_sakala.events");
    expect(seed).not.toContain("append_event");
  });
});
