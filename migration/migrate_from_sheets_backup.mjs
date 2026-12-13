#!/usr/bin/env node
/**
 * Zero-Downtime Data Migration Script: Google Sheets JSON Snapshot -> Supabase PostgreSQL
 *
 * Usage:
 *   1. In your existing portal: Admin -> Database Backups -> Download Local JSON Snapshot
 *   2. Run: npm install pg
 *   3. Run:
 *        SUPABASE_DB_URL="postgresql://postgres:PASS@db.REF.supabase.co:5432/postgres" \
 *        node migration/migrate_from_sheets_backup.mjs ./BKP-DL-YYYYMMDD_database.json
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const schemaMap = JSON.parse(fs.readFileSync(path.join(__dirname, "schema_map.json"), "utf-8"));

const backupPath = process.argv[2];
const tenantId = process.env.TENANT_ID || "default";
const dbUrl = process.env.SUPABASE_DB_URL || process.env.DATABASE_URL;

if (!backupPath || !dbUrl) {
  console.error("Usage: SUPABASE_DB_URL=... node migrate_from_sheets_backup.mjs <backup.json>");
  process.exit(1);
}

const snapshot = JSON.parse(fs.readFileSync(backupPath, "utf-8"));
const sheetsObj = snapshot.sheets || snapshot.database?.sheets || snapshot;

const client = new pg.Client({ connectionString: dbUrl, ssl: { rejectUnauthorized: false } });
await client.connect();

console.log(`Connected to PostgreSQL. Starting migration for tenant "${tenantId}"...`);

let totalTables = 0;
let totalRows = 0;

try {
  await client.query("BEGIN");

  for (const [sheetName, meta] of Object.entries(schemaMap)) {
    const sheetData = sheetsObj[sheetName];
    if (!sheetData || !Array.isArray(sheetData.rows) || sheetData.rows.length === 0) {
      continue;
    }

    const tbl = meta.table;
    const cols = meta.columns;

    // Clear existing rows for this tenant before clean import (idempotent re-runs)
    await client.query(`DELETE FROM public.${tbl} WHERE tenant_id = $1`, [tenantId]);

    const placeholders = cols.map((_, i) => `$${i + 2}`).join(", ");
    const sql = `INSERT INTO public.${tbl} (tenant_id, ${cols.join(", ")}) VALUES ($1, ${placeholders})`;

    for (const rawRow of sheetData.rows) {
      const vals = cols.map((_, idx) => {
        const v = rawRow[idx];
        return v === null || v === undefined ? "" : String(v);
      });
      await client.query(sql, [tenantId, ...vals]);
      totalRows++;
    }

    totalTables++;
    console.log(`  ✓ ${sheetName.padEnd(28)} -> public.${tbl.padEnd(28)} (${sheetData.rows.length} rows)`);
  }

  await client.query("COMMIT");
  console.log(`\nMigration complete! Imported ${totalRows} rows across ${totalTables} PostgreSQL tables.`);
} catch (err) {
  await client.query("ROLLBACK");
  console.error("\nMigration FAILED — rolled back transaction:", err);
  process.exit(1);
} finally {
  await client.end();
}
