import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { decryptSecret, hashSecret, timingSafeEqualStrings } from "@/lib/whatsapp/crypto";
import {
  processarEventoWebhookUazapi,
  UazapiWebhookIncomingPayload,
} from "@/lib/whatsapp/webhookProcessor";

export const dynamic = "force-dynamic";

const MAX_WEBHOOK_BYTES = 65_536; // 64 KB
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQ = 120;

const ipBuckets = new Map<string, { count: number; resetAt: number }>();

function checkWebhookRateLimit(clientKey: string): boolean {
  const now = Date.now();
  const entry = ipBuckets.get(clientKey);
  if (!entry || now > entry.resetAt) {
    ipBuckets.set(clientKey, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (entry.count >= RATE_LIMIT_MAX_REQ) {
    return false;
  }
  entry.count++;
  return true;
}

export async function POST(request: NextRequest) {
  const ip =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown";

  if (!checkWebhookRateLimit(ip)) {
    return NextResponse.json({ error: "Too many requests" }, { status: 429 });
  }

  // Validação explícita do tamanho máximo do payload
  const contentLength = Number(request.headers.get("content-length") || "0");
  if (contentLength > MAX_WEBHOOK_BYTES) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  const rawText = await request.text();
  if (Buffer.byteLength(rawText, "utf8") > MAX_WEBHOOK_BYTES) {
    return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  }

  let payload: UazapiWebhookIncomingPayload;
  try {
    payload = JSON.parse(rawText) as UazapiWebhookIncomingPayload;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return NextResponse.json({ error: "Invalid webhook structure" }, { status: 400 });
  }

  // Exige segredo de alta entropia via query `?secret=...` ou header `x-webhook-secret`
  const providedSecret =
    request.nextUrl.searchParams.get("secret")?.trim() ||
    request.headers.get("x-webhook-secret")?.trim() ||
    "";

  if (!providedSecret || providedSecret.length < 16) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = createAdminClient();
  if (!supabase) {
    return NextResponse.json({ error: "Service unavailable" }, { status: 503 });
  }

  const providedHash = hashSecret(providedSecret);

  const { data: instancias } = await supabase
    .from("whatsapp_instancias")
    .select("id, token_encrypted, webhook_secret_hash, ativa")
    .eq("ativa", true)
    .limit(5);

  const matchedInstance = (instancias || []).find((inst) =>
    timingSafeEqualStrings(inst.webhook_secret_hash, providedHash)
  );

  if (!matchedInstance) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Quando o payload traz `token` (conforme WebhookEvent da Uazapi), valida vínculo estrito com a instância
  if (typeof payload.token === "string" && payload.token.trim().length > 0) {
    try {
      const expectedToken = decryptSecret(matchedInstance.token_encrypted);
      if (!timingSafeEqualStrings(expectedToken, payload.token.trim())) {
        return NextResponse.json({ error: "Instance token mismatch" }, { status: 401 });
      }
    } catch {
      return NextResponse.json({ error: "Server decryption unavailable" }, { status: 500 });
    }
  }

  try {
    const result = await processarEventoWebhookUazapi({
      supabase,
      instanciaId: matchedInstance.id,
      payload,
    });

    return NextResponse.json({ ok: true, status: result.status, reason: result.reason });
  } catch (err) {
    console.error("[Webhook Uazapi] Falha controlada ao processar evento:", err instanceof Error ? err.message : "unknown");
    return NextResponse.json({ error: "Processing error" }, { status: 500 });
  }
}
