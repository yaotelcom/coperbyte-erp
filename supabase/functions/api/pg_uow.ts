// PostgreSQL Unit-of-Work Runtime for Supabase Edge Functions
// Replaces Google Sheets / Drive / CacheService / PropertiesService / MailApp with
// native PostgreSQL ACID transactions, Supabase Storage, and Resend/Termii APIs.

import { Pool, PoolClient } from "https://deno.land/x/postgres@v0.19.3/mod.ts";
import { ALL_SHEET_NAMES, SCHEMA_REGISTRY, TableSchema } from "./schema_registry.ts";
import {
  base64DecodeToBytes,
  base64EncodeBytes,
  hmacBytes,
  sha1Bytes,
  sha256Bytes,
  toSignedByteArray,
  toUtf8Bytes,
} from "./crypto_sync.ts";

const FOLDER_TO_BUCKET: Record<string, string> = {
  "Finger Chops Payment Receipts": "receipts",
  "Finger Chops Store Waybills": "waybills",
  "Finger Chops Expense Vouchers": "expense-vouchers",
  "Finger Chops Support Evidence": "support-evidence",
  "Finger Chops Maintenance Photos": "maintenance-photos",
  "Finger Chops Customer Documents": "customer-docs",
  "Finger Chops Customer Photos": "customer-photos",
  "Finger Chops Staff Photos": "staff-photos",
  "Finger Chops HelpDesk Attachments": "helpdesk-attachments",
  "Finger Chops Database Backups": "backups",
};

// Per-action table hydration map (loads ONLY the tables required for each request)
const BASE_TABLES = ["Settings", "Audit_Log"];

export const ACTION_TABLES: Record<string, string[]> = {
  license_status: ["Settings"],
  bootstrap: ["Settings", "Products"],
  activate_license_key: ["Settings", "Audit_Log"],
  developer_issue_license: ["Settings", "Audit_Log"],
  track: ["Settings", "Orders"],
  track_ticket: ["Settings", "Customer_Tickets"],
  track_helpdesk_public: ["Settings", "Staff_HelpDesk_Tickets"],
  customer_credit_status: ["Settings", "Customers", "Orders"],
  staff_login: ["Settings", "Staff_Users", "Registered_Devices", "Audit_Log"],
  customer_login: ["Settings", "Customers", "Orders", "Registered_Devices", "Audit_Log"],
  verify_device_otp: ["Settings", "Staff_Users", "Customers", "Orders", "Registered_Devices", "Audit_Log"],
  resend_device_otp: ["Settings", "Staff_Users", "Customers", "Registered_Devices"],
  list_devices: ["Settings", "Registered_Devices"],
  update_device_status: ["Settings", "Registered_Devices", "Audit_Log"],
  verify_mfa: ["Settings", "Staff_Users", "Customers", "Orders", "Audit_Log"],
  resend_mfa_otp: ["Settings", "Staff_Users", "Customers"],
  complete_first_login_password: ["Settings", "Staff_Users", "Customers", "Orders", "Audit_Log"],
  request_customer_access: ["Settings", "Customers", "Audit_Log"],
  create_order: ["Settings", "Products", "Customers", "Orders", "Audit_Log"],
  create_helpdesk_login_issue: ["Settings", "Staff_HelpDesk_Tickets", "Audit_Log"],
  create_ticket_public: ["Settings", "Customer_Tickets", "Staff_Users", "Audit_Log"],
  push_omnichannel_ticket: ["Settings", "Customer_Tickets", "Staff_Users", "Audit_Log"],
  push_biometric_punch: ["Settings", "HR_Employees", "HR_Attendance", "Audit_Log"],

  // Authenticated GETs
  list_orders: ["Settings", "Orders", "Customer_Credit_Payments"],
  list_cashier_desk: ["Settings", "Orders", "Cashier_Payments"],
  list_staff_order_customers: ["Settings", "Customers", "Orders"],
  list_tickets: ["Settings", "Customer_Tickets", "Staff_Users"],
  list_helpdesk: ["Settings", "Staff_HelpDesk_Tickets", "Staff_Users", "Maintenance_Equipment"],
  list_maintenance: ["Settings", "Maintenance_Equipment", "Maintenance_WorkOrders", "Spare_Parts_Inventory", "Spare_Parts_Txns"],
  list_customer_register: ["Settings", "Customer_Register", "Customer_Photos", "Staff_Users"],
  list_inventory: ["Settings", "Raw_Materials", "Inventory_Transactions"],
  list_premix: ["Settings", "PreMix_Stock", "PreMix_Receives", "PreMix_Issues"],
  list_mixing: ["Settings", "Mixing_Stock", "Mixing_Receives", "Mixing_Batches"],
  list_bakers: ["Settings", "Baking_Batches", "Finished_Goods_Stock", "PreMix_Issues", "Mixing_Batches"],
  list_packaging: ["Settings", "Packaging_QAQC"],
  list_fg_store: ["Settings", "FG_Receives", "FG_Stock", "FG_Issues"],
  list_sales_unit: ["Settings", "Sales_Receives", "Sales_Stock", "Sales_Releases", "Orders", "Staff_Users"],
  list_expenses: ["Settings", "Expenses", "Chart_of_Accounts"],
  list_accounting: ["Settings", "Chart_of_Accounts", "GL_Journal"],
  list_hr: ["Settings", "HR_Employees", "HR_Attendance", "HR_Leave_Requests", "HR_Staff_Loans", "HR_Payroll", "HR_Staff_Photos", "Staff_Users"],
  list_marketer_sales: ["Settings", "Marketer_Sales", "Staff_Users"],
  list_control_flags: ["Settings", "Executive_Control_Flags"],
  list_staff: ["Settings", "Staff_Users"],
  list_customers: ["Settings", "Customers"],
  list_audit: ["Settings", "Audit_Log"],
  list_backups: ["Settings", "Backup_Logs"],
  download_backup_json: ALL_SHEET_NAMES,

  // Authenticated POSTs (grouped by domain + GL auto-posting)
  create_helpdesk_ticket: ["Settings", "Staff_HelpDesk_Tickets", "Audit_Log"],
  update_helpdesk_ticket: ["Settings", "Staff_HelpDesk_Tickets", "Maintenance_WorkOrders", "Audit_Log"],
  collect_cashier_payment: ["Settings", "Orders", "Cashier_Payments", "Customers", "Chart_of_Accounts", "GL_Journal", "Audit_Log"],
  void_cashier_payment: ["Settings", "Orders", "Cashier_Payments", "Customers", "Chart_of_Accounts", "GL_Journal", "Audit_Log"],
  create_order_on_behalf: ["Settings", "Products", "Customers", "Orders", "Chart_of_Accounts", "GL_Journal", "Audit_Log"],
  update_status: ["Settings", "Orders", "Cashier_Payments", "Chart_of_Accounts", "GL_Journal", "Audit_Log"],
  approve_credit_order: ["Settings", "Orders", "Customers", "Chart_of_Accounts", "GL_Journal", "Audit_Log"],
  record_credit_payment: ["Settings", "Orders", "Customers", "Customer_Credit_Payments", "Chart_of_Accounts", "GL_Journal", "Audit_Log"],
  save_customer_registration: ["Settings", "Customer_Register", "Customers", "Audit_Log"],
  approve_customer_registration: ["Settings", "Customer_Register", "Customers", "Audit_Log"],
  save_customer_photo: ["Settings", "Customer_Register", "Customer_Photos", "Audit_Log"],
  create_ticket_staff: ["Settings", "Customer_Tickets", "Staff_Users", "Audit_Log"],
  update_ticket: ["Settings", "Customer_Tickets", "Staff_Users", "Executive_Control_Flags", "Audit_Log"],
  create_control_flag: ["Settings", "Executive_Control_Flags", "Audit_Log"],
  update_control_flag: ["Settings", "Executive_Control_Flags", "Audit_Log"],
  save_maintenance_equipment: ["Settings", "Maintenance_Equipment", "Audit_Log"],
  create_maintenance_wo: ["Settings", "Maintenance_Equipment", "Maintenance_WorkOrders", "Audit_Log"],
  update_maintenance_wo: ["Settings", "Maintenance_Equipment", "Maintenance_WorkOrders", "Chart_of_Accounts", "GL_Journal", "Audit_Log"],
  save_spare_part: ["Settings", "Spare_Parts_Inventory", "Audit_Log"],
  create_spare_part_txn: ["Settings", "Spare_Parts_Inventory", "Spare_Parts_Txns", "Maintenance_WorkOrders", "Audit_Log"],
  approve_spare_part_request: ["Settings", "Spare_Parts_Inventory", "Spare_Parts_Txns", "Audit_Log"],
  release_spare_part_txn: ["Settings", "Spare_Parts_Inventory", "Spare_Parts_Txns", "Maintenance_WorkOrders", "Audit_Log"],
  sync_operational_gl: [
    "Settings", "Chart_of_Accounts", "GL_Journal", "Expenses", "Orders", "Cashier_Payments",
    "Customer_Credit_Payments", "Sales_Releases", "Marketer_Sales", "Inventory_Transactions",
    "HR_Staff_Loans", "HR_Payroll", "Maintenance_WorkOrders", "Audit_Log",
  ],
  run_backup_now: ALL_SHEET_NAMES,
};

interface RowRecord {
  _row_id: number | null; // null = newly appended row
  values: unknown[];
  dirty: boolean;
}

interface StagedUpload {
  bucket: string;
  objectPath: string;
  bytes: Uint8Array;
  mimeType: string;
}

interface QueuedEmail {
  to: string;
  subject: string;
  body: string;
  cc?: string;
}

interface QueuedWebhook {
  url: string;
  options: Record<string, unknown>;
}

let sharedPool: Pool | null = null;

export function getPgPool(): Pool {
  if (!sharedPool) {
    const dbUrl = Deno.env.get("SUPABASE_DB_URL") || Deno.env.get("DATABASE_URL") || "";
    if (!dbUrl) throw new Error("SUPABASE_DB_URL environment variable is not configured.");
    sharedPool = new Pool(dbUrl, 10, true);
  }
  return sharedPool;
}

class SheetAdapter {
  readonly name: string;
  readonly schema: TableSchema;
  rows: RowRecord[];

  constructor(name: string, schema: TableSchema, rows: RowRecord[]) {
    this.name = name;
    this.schema = schema;
    this.rows = rows;
  }

  getName(): string { return this.name; }
  getLastRow(): number { return this.rows.length + 1; } // row 1 = virtual header
  getLastColumn(): number { return this.schema.columns.length; }
  setFrozenRows(_n: number) { return this; }

  appendRow(arr: unknown[]) {
    const colLen = this.schema.columns.length;
    const padded = new Array(colLen).fill("");
    for (let i = 0; i < Math.min(arr.length, colLen); i++) {
      padded[i] = arr[i] === null || arr[i] === undefined ? "" : arr[i];
    }
    this.rows.push({ _row_id: null, values: padded, dirty: true });
    return this;
  }

  getRange(row: number, col: number, numRows = 1, numCols = 1) {
    const self = this;
    return {
      getValues(): unknown[][] {
        const out: unknown[][] = [];
        for (let r = 0; r < numRows; r++) {
          const sheetRowNum = row + r;
          const line: unknown[] = [];
          for (let c = 0; c < numCols; c++) {
            const colIdx = col - 1 + c;
            if (sheetRowNum === 1) {
              line.push(self.schema.headers[colIdx] ?? "");
            } else {
              const rec = self.rows[sheetRowNum - 2];
              line.push(rec ? (rec.values[colIdx] ?? "") : "");
            }
          }
          out.push(line);
        }
        return out;
      },
      setValues(matrix: unknown[][]) {
        for (let r = 0; r < matrix.length; r++) {
          const sheetRowNum = row + r;
          if (sheetRowNum === 1) continue; // headers live in Postgres DDL
          const rec = self.rows[sheetRowNum - 2];
          if (!rec) continue;
          const line = matrix[r];
          for (let c = 0; c < line.length; c++) {
            const colIdx = col - 1 + c;
            if (colIdx >= 0 && colIdx < self.schema.columns.length) {
              rec.values[colIdx] = line[c] === null || line[c] === undefined ? "" : line[c];
              rec.dirty = true;
            }
          }
        }
        return this;
      },
      setValue(val: unknown) {
        return this.setValues([[val]]);
      },
      setFontWeight() { return this; },
      setBackground() { return this; },
      setFontColor() { return this; },
    };
  }
}

export class PgUnitOfWork {
  readonly tenantId: string;
  private client: PoolClient;
  private sheets = new Map<string, SheetAdapter>();
  private props = new Map<string, string>();
  private dirtyProps = new Map<string, string>();
  private cacheMem = new Map<string, string>();
  private cachePuts: Array<{ key: string; val: string; ttlSec: number }> = [];
  private cacheRemoves: string[] = [];
  private stagedUploads: StagedUpload[] = [];
  private queuedEmails: QueuedEmail[] = [];
  private queuedWebhooks: QueuedWebhook[] = [];

  constructor(client: PoolClient, tenantId = "default") {
    this.client = client;
    this.tenantId = tenantId;
  }

  async begin(action: string, authHints: { token?: string; challengeToken?: string }) {
    await this.client.queryArray("BEGIN");

    // 1. Load Properties (Deno.env defaults + PostgreSQL app_properties overrides)
    for (const k of [
      "API_SECRET", "HASH_PEPPER", "LICENSE_MASTER_SECRET", "ACTIVE_LICENSE_KEY",
      "INITIAL_ADMIN_USER", "INITIAL_ADMIN_PIN", "INITIAL_ADMIN_EMAIL",
      "TERMII_API_KEY", "TERMII_SENDER_ID", "BACKUP_EXTERNAL_API_KEY",
    ]) {
      const envVal = Deno.env.get(k);
      if (envVal !== undefined) this.props.set(k, envVal);
    }
    const propRes = await this.client.queryObject<{ prop_key: string; prop_value: string }>(
      "SELECT prop_key, prop_value FROM public.app_properties WHERE tenant_id = $1",
      [this.tenantId],
    );
    for (const r of propRes.rows) this.props.set(r.prop_key, r.prop_value);

    // 2. Hydrate session / challenge cache from PostgreSQL
    if (authHints.token) {
      const sRes = await this.client.queryObject<{ staff_id: string; payload: unknown }>(
        "SELECT staff_id, payload FROM public.app_sessions WHERE token = $1 AND tenant_id = $2 AND expires_at > NOW()",
        [authHints.token, this.tenantId],
      );
      if (sRes.rows.length > 0) {
        const sRow = sRes.rows[0];
        this.cacheMem.set("STAFF_TOK_" + authHints.token, JSON.stringify(sRow.payload));
        const revRes = await this.client.queryObject<{ revoked_at_ms: number }>(
          "SELECT revoked_at_ms FROM public.app_session_revocations WHERE tenant_id = $1 AND staff_id = $2",
          [this.tenantId, sRow.staff_id],
        );
        if (revRes.rows.length > 0) {
          this.cacheMem.set("STAFF_REV_" + sRow.staff_id, String(revRes.rows[0].revoked_at_ms));
        }
      }
    }
    if (authHints.challengeToken) {
      const cRes = await this.client.queryObject<{ payload: unknown }>(
        "SELECT payload FROM public.auth_challenges WHERE challenge_token = $1 AND tenant_id = $2 AND expires_at > NOW()",
        [authHints.challengeToken, this.tenantId],
      );
      if (cRes.rows.length > 0) {
        this.cacheMem.set("AUTH_CHAL_" + authHints.challengeToken, JSON.stringify(cRes.rows[0].payload));
      }
    }
    // Load active TOTP replay guard keys (tiny table, 90s TTL)
    const totpRes = await this.client.queryObject<{ replay_key: string }>(
      "SELECT replay_key FROM public.totp_replay_guard WHERE expires_at > NOW()",
    );
    for (const r of totpRes.rows) this.cacheMem.set(r.replay_key, "1");

    // 3. Hydrate only the tables needed for this action (fallback to all tables if unmapped)
    const targetNames = ACTION_TABLES[action] || ALL_SHEET_NAMES;
    const uniqueNames = Array.from(new Set([...BASE_TABLES, ...targetNames]));
    for (const sheetName of uniqueNames) {
      const meta = SCHEMA_REGISTRY[sheetName];
      if (!meta) continue;
      const colList = meta.columns.join(", ");
      const qRes = await this.client.queryArray(
        `SELECT _row_id, ${colList} FROM public.${meta.table} WHERE tenant_id = $1 ORDER BY _row_id ASC`,
        [this.tenantId],
      );
      const rows: RowRecord[] = qRes.rows.map((r) => ({
        _row_id: Number(r[0]),
        values: r.slice(1).map((v) => (v === null || v === undefined ? "" : v)),
        dirty: false,
      }));
      this.sheets.set(sheetName, new SheetAdapter(sheetName, meta, rows));
    }
  }

  async commit() {
    // 1. Upload all staged files/photos to Supabase Storage BEFORE committing DB
    const supaUrl = (Deno.env.get("SUPABASE_URL") || "").replace(/\/+$/, "");
    const srvKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
    for (const up of this.stagedUploads) {
      if (!supaUrl || !srvKey) continue;
      const uploadUrl = `${supaUrl}/storage/v1/object/${up.bucket}/${up.objectPath}`;
      const resp = await fetch(uploadUrl, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${srvKey}`,
          apikey: srvKey,
          "Content-Type": up.mimeType || "application/octet-stream",
          "x-upsert": "true",
        },
        body: up.bytes,
      });
      if (!resp.ok) {
        const errTxt = await resp.text();
        throw new Error(`Supabase Storage upload failed (${up.bucket}): ${errTxt}`);
      }
    }

    // 2. Flush dirty & inserted rows to PostgreSQL tables
    for (const adapter of this.sheets.values()) {
      const meta = adapter.schema;
      const cols = meta.columns;
      for (const rec of adapter.rows) {
        if (!rec.dirty) continue;
        const stringVals = rec.values.map((v) => (v === null || v === undefined ? "" : String(v)));
        if (rec._row_id === null) {
          const placeholders = cols.map((_, i) => `$${i + 2}`).join(", ");
          const ins = await this.client.queryArray(
            `INSERT INTO public.${meta.table} (tenant_id, ${cols.join(", ")}) VALUES ($1, ${placeholders}) RETURNING _row_id`,
            [this.tenantId, ...stringVals],
          );
          rec._row_id = Number(ins.rows[0][0]);
        } else {
          const setClause = cols.map((c, i) => `${c} = $${i + 1}`).join(", ");
          await this.client.queryArray(
            `UPDATE public.${meta.table} SET ${setClause} WHERE _row_id = $${cols.length + 1} AND tenant_id = $${cols.length + 2}`,
            [...stringVals, rec._row_id, this.tenantId],
          );
        }
        rec.dirty = false;
      }
    }

    // 3. Flush PropertiesService updates
    for (const [k, v] of this.dirtyProps.entries()) {
      await this.client.queryArray(
        `INSERT INTO public.app_properties (tenant_id, prop_key, prop_value, updated_at)
         VALUES ($1, $2, $3, NOW())
         ON CONFLICT (tenant_id, prop_key) DO UPDATE SET prop_value = EXCLUDED.prop_value, updated_at = NOW()`,
        [this.tenantId, k, v],
      );
    }

    // 4. Flush CacheService session / challenge / TOTP mutations
    for (const k of this.cacheRemoves) {
      if (k.startsWith("STAFF_TOK_")) {
        await this.client.queryArray("DELETE FROM public.app_sessions WHERE token = $1", [k.slice(10)]);
      } else if (k.startsWith("AUTH_CHAL_")) {
        await this.client.queryArray("DELETE FROM public.auth_challenges WHERE challenge_token = $1", [k.slice(10)]);
      }
    }
    for (const p of this.cachePuts) {
      if (p.key.startsWith("STAFF_TOK_")) {
        const parsed = JSON.parse(p.val);
        await this.client.queryArray(
          `INSERT INTO public.app_sessions (token, tenant_id, staff_id, payload, expires_at)
           VALUES ($1, $2, $3, $4::jsonb, NOW() + ($5 || ' seconds')::interval)
           ON CONFLICT (token) DO UPDATE SET payload = EXCLUDED.payload, expires_at = EXCLUDED.expires_at`,
          [p.key.slice(10), this.tenantId, String(parsed.staffId || ""), p.val, String(p.ttlSec)],
        );
      } else if (p.key.startsWith("STAFF_REV_")) {
        await this.client.queryArray(
          `INSERT INTO public.app_session_revocations (tenant_id, staff_id, revoked_at_ms)
           VALUES ($1, $2, $3)
           ON CONFLICT (tenant_id, staff_id) DO UPDATE SET revoked_at_ms = EXCLUDED.revoked_at_ms`,
          [this.tenantId, p.key.slice(10), Number(p.val)],
        );
      } else if (p.key.startsWith("AUTH_CHAL_")) {
        await this.client.queryArray(
          `INSERT INTO public.auth_challenges (challenge_token, tenant_id, payload, expires_at)
           VALUES ($1, $2, $3::jsonb, NOW() + ($4 || ' seconds')::interval)
           ON CONFLICT (challenge_token) DO UPDATE SET payload = EXCLUDED.payload, expires_at = EXCLUDED.expires_at`,
          [p.key.slice(10), this.tenantId, p.val, String(p.ttlSec)],
        );
      } else if (p.key.startsWith("TOTP_USED_")) {
        await this.client.queryArray(
          `INSERT INTO public.totp_replay_guard (replay_key, expires_at)
           VALUES ($1, NOW() + ($2 || ' seconds')::interval)
           ON CONFLICT (replay_key) DO NOTHING`,
          [p.key, String(p.ttlSec)],
        );
      }
    }

    await this.client.queryArray("COMMIT");

    // 5. Post-commit async side effects (Email via Resend, SMS via Termii, Webhooks)
    await this.dispatchSideEffects();
  }

  async rollback() {
    try { await this.client.queryArray("ROLLBACK"); } catch { /* ignore */ }
  }

  private async dispatchSideEffects() {
    const resendKey = Deno.env.get("RESEND_API_KEY") || "";
    const fromEmail = Deno.env.get("RESEND_FROM_EMAIL") || "Finger Chops Portal <noreply@fingerchops.com>";
    for (const mail of this.queuedEmails) {
      if (!resendKey || !mail.to) continue;
      try {
        await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            from: fromEmail,
            to: [mail.to],
            cc: mail.cc ? mail.cc.split(",").map((s) => s.trim()).filter(Boolean) : undefined,
            subject: mail.subject,
            text: mail.body,
          }),
        });
      } catch (e) { console.error("Resend email error:", e); }
    }
    for (const wh of this.queuedWebhooks) {
      try {
        await fetch(wh.url, {
          method: String(wh.options.method || "post").toUpperCase(),
          headers: {
            "Content-Type": String(wh.options.contentType || "application/json"),
            ...((wh.options.headers as Record<string, string>) || {}),
          },
          body: typeof wh.options.payload === "string" ? wh.options.payload : JSON.stringify(wh.options.payload),
        });
      } catch (e) { console.error("Webhook/SMS dispatch error:", e); }
    }
  }

  buildRuntimeGlobals() {
    const uow = this;
    const supaUrl = (Deno.env.get("SUPABASE_URL") || "").replace(/\/+$/, "");

    const makeBlob = (bytes: Uint8Array, mimeType: string, name: string) => ({
      _bytes: bytes,
      _mimeType: mimeType || "application/octet-stream",
      _name: name || "file.bin",
      getBytes: () => toSignedByteArray(bytes),
      getDataAsString: (_cs?: string) => new TextDecoder().decode(bytes),
      getContentType: () => mimeType || "application/octet-stream",
      getName: () => name || "file.bin",
      setName(n: string) { this._name = n; return this; },
    });

    const makeFolder = (folderName: string) => {
      const bucket = FOLDER_TO_BUCKET[folderName] || "receipts";
      return {
        getUrl: () => `${supaUrl}/storage/v1/object/public/${bucket}`,
        addEditor: () => {},
        addViewer: () => {},
        getFiles: () => ({ hasNext: () => false }),
        createFile(blob: ReturnType<typeof makeBlob>) {
          const safeName = `${Date.now()}_${String(blob._name || "file").replace(/[^a-zA-Z0-9._-]/g, "_")}`;
          const objectPath = `${uow.tenantId}/${safeName}`;
          uow.stagedUploads.push({
            bucket,
            objectPath,
            bytes: blob._bytes,
            mimeType: blob._mimeType,
          });
          const publicUrl = `${supaUrl}/storage/v1/object/public/${bucket}/${objectPath}`;
          return {
            getId: () => objectPath,
            getUrl: () => publicUrl,
            getSize: () => blob._bytes.length,
            setSharing: () => {},
          };
        },
      };
    };

    const SpreadsheetApp = {
      getActiveSpreadsheet: () => ({
        getId: () => `supabase:${uow.tenantId}`,
        getName: () => "Finger Chops Ventures (Supabase PostgreSQL)",
        getSheets: () => Array.from(uow.sheets.values()),
        getSheetByName: (name: string) => uow.sheets.get(name) || null,
        insertSheet: (name: string) => {
          const meta = SCHEMA_REGISTRY[name];
          if (!meta) throw new Error(`Unknown table/sheet: ${name}`);
          const adapter = new SheetAdapter(name, meta, []);
          uow.sheets.set(name, adapter);
          return adapter;
        },
      }),
    };

    const DriveApp = {
      Access: { ANYONE_WITH_LINK: "ANYONE_WITH_LINK" },
      Permission: { VIEW: "VIEW" },
      getFoldersByName: (name: string) => {
        let returned = false;
        return {
          hasNext: () => !returned,
          next: () => { returned = true; return makeFolder(name); },
        };
      },
      createFolder: (name: string) => makeFolder(name),
    };

    const CacheService = {
      getScriptCache: () => ({
        get: (key: string) => uow.cacheMem.get(key) ?? null,
        put: (key: string, val: string, ttlSec = 600) => {
          uow.cacheMem.set(key, String(val));
          uow.cachePuts.push({ key, val: String(val), ttlSec });
        },
        remove: (key: string) => {
          uow.cacheMem.delete(key);
          uow.cacheRemoves.push(key);
        },
      }),
    };

    const PropertiesService = {
      getScriptProperties: () => ({
        getProperty: (k: string) => uow.props.get(k) ?? null,
        setProperty: (k: string, v: string) => {
          uow.props.set(k, String(v));
          uow.dirtyProps.set(k, String(v));
        },
        setProperties: (obj: Record<string, string>) => {
          for (const [k, v] of Object.entries(obj)) {
            uow.props.set(k, String(v));
            uow.dirtyProps.set(k, String(v));
          }
        },
      }),
    };

    const Utilities = {
      DigestAlgorithm: { SHA_256: "SHA_256", SHA_1: "SHA_1" },
      MacAlgorithm: { HMAC_SHA_1: "HMAC_SHA_1", HMAC_SHA_256: "HMAC_SHA_256" },
      Charset: { UTF_8: "UTF_8" },
      getUuid: () => crypto.randomUUID(),
      computeDigest: (algo: string, data: string | Uint8Array | number[]) => {
        const b = toUtf8Bytes(data);
        const out = algo === "SHA_1" ? sha1Bytes(b) : sha256Bytes(b);
        return toSignedByteArray(out);
      },
      computeHmacSignature: (algo: string, data: string | Uint8Array | number[], key: string | Uint8Array | number[]) => {
        const out = hmacBytes(algo === "HMAC_SHA_256" ? sha256Bytes : sha1Bytes, toUtf8Bytes(key), toUtf8Bytes(data));
        return toSignedByteArray(out);
      },
      computeHmacSha256Signature: (data: string | Uint8Array | number[], key: string | Uint8Array | number[]) => {
        return toSignedByteArray(hmacBytes(sha256Bytes, toUtf8Bytes(key), toUtf8Bytes(data)));
      },
      base64EncodeWebSafe: (bytes: number[] | Uint8Array) => {
        return base64EncodeBytes(toUtf8Bytes(bytes)).replace(/\+/g, "-").replace(/\//g, "_");
      },
      base64Decode: (b64: string) => toSignedByteArray(base64DecodeToBytes(b64)),
      newBlob: (data: string | number[] | Uint8Array, mimeType?: string, name?: string) => {
        return makeBlob(toUtf8Bytes(data), mimeType || "application/octet-stream", name || "file.bin");
      },
      zip: (blobs: Array<ReturnType<typeof makeBlob>>, name?: string) => {
        // Store JSON payload cleanly as UTF-8 blob for Supabase Storage backups
        const primary = blobs[0] ? blobs[0]._bytes : new Uint8Array();
        return makeBlob(primary, "application/json", (name || "backup.json").replace(/\.zip$/i, ".json"));
      },
    };

    const MailApp = {
      sendEmail: (to: string, subject: string, body: string, opts?: { cc?: string }) => {
        uow.queuedEmails.push({ to, subject, body, cc: opts?.cc });
      },
    };

    const UrlFetchApp = {
      fetch: (url: string, options: Record<string, unknown> = {}) => {
        uow.queuedWebhooks.push({ url, options });
        return {
          getResponseCode: () => 200,
          getContentText: () => JSON.stringify({ status: "queued" }),
          getBlob: () => makeBlob(new Uint8Array(), "application/octet-stream", "export.bin"),
        };
      },
    };

    const LockService = {
      getScriptLock: () => ({
        tryLock: () => true,
        releaseLock: () => {},
      }),
    };

    const ScriptApp = {
      getProjectTriggers: () => [],
      deleteTrigger: () => {},
      getOAuthToken: () => "",
      newTrigger: () => ({
        timeBased: () => ({
          everyMinutes: () => ({ create: () => {} }),
          everyHours: () => ({ create: () => {} }),
          everyDays: () => ({ atHour: () => ({ create: () => {} }) }),
        }),
        forSpreadsheet: () => ({ onChange: () => ({ create: () => {} }) }),
      }),
    };

    const ContentService = {
      MimeType: { JSON: "application/json" },
      createTextOutput: (text: string) => ({
        _text: text,
        setMimeType() { return this; },
        getContent() { return text; },
      }),
    };

    const Logger = {
      log: (...args: unknown[]) => console.log("[FCV-PG]", ...args),
    };

    return {
      SpreadsheetApp,
      DriveApp,
      CacheService,
      PropertiesService,
      Utilities,
      MailApp,
      UrlFetchApp,
      LockService,
      ScriptApp,
      ContentService,
      Logger,
    };
  }
}
