// Cloudflare Worker: Serves Static ERP Assets + Handles Twilio Inbound SMS/WhatsApp Webhooks
// Bridges Twilio form-encoded POST webhooks -> Google Apps Script (handling GAS 302 redirects) -> TwiML XML reply.

const DEFAULT_APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbzV-ZSfbkApAQKGnvGeiwbiWfSECXOf_lpYR5Z7F15ohGyzD5jCwmXHD5k5TNQg3w9xlw/exec";
const DEFAULT_API_SECRET = "2026fcv1204";

function escapeXml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function twimlResponse(messageText) {
  const xml = `<?xml version="1.0" encoding="UTF-8"?><Response><Message>${escapeXml(messageText)}</Message></Response>`;
  return new Response(xml, {
    status: 200,
    headers: { "Content-Type": "text/xml; charset=utf-8" },
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Twilio Inbound Webhook Endpoint: https://<your-worker-domain>/twilio-webhook
    if (url.pathname === "/twilio-webhook" || url.pathname === "/api/twilio-webhook") {
      if (request.method === "GET") {
        return new Response("Coperbyte Twilio Omnichannel Webhook is active. Configure Twilio to send HTTP POST here.", {
          status: 200,
          headers: { "Content-Type": "text/plain; charset=utf-8" },
        });
      }

      if (request.method !== "POST") {
        return new Response("Method Not Allowed", { status: 405 });
      }

      try {
        const contentType = (request.headers.get("content-type") || "").toLowerCase();
        const fields = {};
        if (contentType.includes("application/json")) {
          Object.assign(fields, await request.json());
        } else {
          const formData = await request.formData();
          for (const [k, v] of formData.entries()) {
            fields[k] = typeof v === "string" ? v : "";
          }
        }

        const gasUrl = (env && env.APPS_SCRIPT_URL) || DEFAULT_APPS_SCRIPT_URL;
        const apiKey = (env && env.API_SECRET) || DEFAULT_API_SECRET;

        const payload = {
          action: "twilio_inbound",
          apiKey,
          From: fields.From || fields.from || "",
          To: fields.To || fields.to || "",
          Body: fields.Body || fields.body || "",
          ProfileName: fields.ProfileName || fields.profileName || "",
          MediaUrl0: fields.MediaUrl0 || fields.mediaUrl || "",
          MessageSid: fields.MessageSid || "",
        };

        const gasResp = await fetch(gasUrl, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify(payload),
          redirect: "follow",
        });

        const rawText = await gasResp.text();
        let data = null;
        try {
          data = JSON.parse(rawText);
        } catch {
          data = null;
        }

        if (data && data.replyText) {
          return twimlResponse(data.replyText);
        }
        return twimlResponse("Thank you for contacting Coperbyte Technologies. Your message has been received.");
      } catch (err) {
        console.error("Twilio webhook proxy error:", err);
        return twimlResponse("We received your message, but our system is momentarily busy. Please try again shortly.");
      }
    }

    // All other requests -> serve the static ERP web app
    return env.ASSETS.fetch(request);
  },
};
