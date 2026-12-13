// Finger Chops Ventures — Supabase PostgreSQL Edge Function API
// Replaces Google Apps Script Web App with horizontally scaled Deno + PostgreSQL ACID transactions.

import { getPgPool, PgUnitOfWork } from "./pg_uow.ts";
import { createBusinessLogic } from "./business_logic.js";

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-tenant-id",
};

function jsonResp(body: string | Record<string, unknown>, status = 200): Response {
  const payload = typeof body === "string" ? body : JSON.stringify(body);
  return new Response(payload, {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json; charset=utf-8" },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: CORS_HEADERS });
  }

  const url = new URL(req.url);
  if (url.pathname.endsWith("/health")) {
    return jsonResp({ status: "success", engine: "supabase-postgresql", timestamp: new Date().toISOString() });
  }

  const tenantId = (req.headers.get("x-tenant-id") || url.searchParams.get("tenant") || "default").trim();
  const pool = getPgPool();
  const client = await pool.connect();
  const uow = new PgUnitOfWork(client, tenantId);

  try {
    if (req.method === "GET") {
      const params: Record<string, string> = {};
      url.searchParams.forEach((v, k) => { params[k] = v; });
      const action = params.action || "bootstrap";

      await uow.begin(action, { token: params.token });
      const logic = createBusinessLogic(uow.buildRuntimeGlobals());
      const out = logic.doGet({ parameter: params });
      await uow.commit();
      return jsonResp(out.getContent(), 200);
    }

    if (req.method === "POST") {
      const rawBody = await req.text();
      let parsed: Record<string, unknown> = {};
      try { parsed = JSON.parse(rawBody || "{}"); } catch {
        await uow.rollback();
        return jsonResp({ status: "error", message: "Invalid JSON payload." }, 400);
      }

      const action = String(parsed.action || "");
      await uow.begin(action, {
        token: parsed.token ? String(parsed.token) : undefined,
        challengeToken: parsed.challengeToken ? String(parsed.challengeToken) : undefined,
      });
      const logic = createBusinessLogic(uow.buildRuntimeGlobals());
      const out = logic.doPost({ postData: { contents: rawBody } });
      await uow.commit();
      return jsonResp(out.getContent(), 200);
    }

    return jsonResp({ status: "error", message: `Method ${req.method} not allowed.` }, 405);
  } catch (err) {
    await uow.rollback();
    console.error("[FCV-API-ERROR]", err);
    return jsonResp({
      status: "error",
      message: err instanceof Error ? err.message : String(err),
    }, 500);
  } finally {
    client.release();
  }
});
