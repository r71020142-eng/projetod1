import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  getProviderConfigSummary,
  requireActiveAdmin,
} from "@/lib/whatsapp/adminAuth";
import { decryptSecret } from "@/lib/whatsapp/crypto";
import {
  conectarInstanciaUazapi,
  configurarWebhookUazapi,
  desconectarInstanciaUazapi,
} from "@/lib/whatsapp/uazapiClient";

export const dynamic = "force-dynamic";

function resolveWebhookUrl(request: NextRequest, secret: string): string | null {
  const configured =
    process.env.WHATSAPP_WEBHOOK_BASE_URL?.trim() ||
    process.env.NEXT_PUBLIC_APP_URL?.trim();

  let base = configured;
  if (!base) {
    base = request.nextUrl.origin;
  }

  try {
    const parsed = new URL(base);
    if (parsed.protocol !== "https:" && process.env.NODE_ENV === "production") {
      return null;
    }
    return `${parsed.origin}/api/webhooks/whatsapp/uazapi?secret=${encodeURIComponent(secret)}`;
  } catch {
    return null;
  }
}

export async function POST(request: NextRequest) {
  const adminCheck = await requireActiveAdmin();
  if (!adminCheck.ok) {
    return NextResponse.json({ error: adminCheck.error }, { status: adminCheck.status });
  }

  const cfg = getProviderConfigSummary();
  if (!cfg.configured) {
    return NextResponse.json(
      { error: "WhatsApp não configurado.", notConfigured: true },
      { status: 503 }
    );
  }

  const body = (await request.json().catch(() => null)) as
    | { action?: "connect" | "disconnect" | "sync_webhook"; phone?: string }
    | null;

  const action = body?.action || "connect";
  const supabase = createAdminClient();
  if (!supabase) {
    return NextResponse.json({ error: "Banco administrativo indisponível." }, { status: 500 });
  }

  const { data: inst } = await supabase
    .from("whatsapp_instancias")
    .select("*")
    .eq("ativa", true)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!inst) {
    return NextResponse.json(
      { error: "Crie uma instância antes de conectar." },
      { status: 404 }
    );
  }

  const tokenPlain = decryptSecret(inst.token_encrypted);
  const webhookSecretPlain = decryptSecret(inst.webhook_secret_encrypted);

  if (action === "disconnect") {
    const disconn = await desconectarInstanciaUazapi({
      serverUrl: inst.server_url,
      token: tokenPlain,
    });
    if (!disconn.ok) {
      return NextResponse.json(
        { error: disconn.error || "Não foi possível desconectar a instância." },
        { status: disconn.statusCode || 502 }
      );
    }

    await supabase
      .from("whatsapp_instancias")
      .update({
        status: "disconnected",
        last_status_check_at: new Date().toISOString(),
      })
      .eq("id", inst.id);

    await supabase.from("auditoria_logs").insert({
      ator_id: adminCheck.userId,
      ator_role: adminCheck.role,
      acao: "DISCONNECT_WHATSAPP_INSTANCE",
      entidade: "whatsapp_instancias",
      identificador_entidade: inst.id,
    });

    return NextResponse.json({ success: true, status: "disconnected" });
  }

  // Configura webhook na Uazapi caso URL HTTPS pública esteja disponível
  const webhookUrl = resolveWebhookUrl(request, webhookSecretPlain);
  let webhookSynced = false;
  if (webhookUrl && webhookUrl.startsWith("https://")) {
    const whRes = await configurarWebhookUazapi({
      serverUrl: inst.server_url,
      token: tokenPlain,
      url: webhookUrl,
      events: ["messages", "connection"],
      enabled: true,
    });
    webhookSynced = whRes.ok;
    if (whRes.ok) {
      await supabase
        .from("whatsapp_instancias")
        .update({
          webhook_enabled: true,
          webhook_events: ["messages", "connection"],
        })
        .eq("id", inst.id);
    }
  }

  if (action === "sync_webhook") {
    if (!webhookUrl || !webhookUrl.startsWith("https://")) {
      return NextResponse.json(
        { error: "Configure uma URL HTTPS pública (WHATSAPP_WEBHOOK_BASE_URL) para registrar o webhook." },
        { status: 400 }
      );
    }
    if (!webhookSynced) {
      return NextResponse.json(
        { error: "Falha ao registrar webhook na Uazapi." },
        { status: 502 }
      );
    }
    return NextResponse.json({ success: true, webhookEnabled: true });
  }

  // action === "connect"
  const phoneDigits =
    typeof body?.phone === "string" && body.phone.trim()
      ? body.phone.replace(/\D/g, "")
      : undefined;

  const conn = await conectarInstanciaUazapi({
    serverUrl: inst.server_url,
    token: tokenPlain,
    phone: phoneDigits,
  });

  if (!conn.ok) {
    return NextResponse.json(
      { error: conn.error || "Erro ao iniciar pareamento na Uazapi." },
      { status: conn.statusCode || 502 }
    );
  }

  const nextStatus = conn.data?.connected
    ? "connected"
    : conn.data?.instance?.status &&
        ["disconnected", "connecting", "connected", "hibernated"].includes(
          conn.data.instance.status
        )
      ? conn.data.instance.status
      : "connecting";

  await supabase
    .from("whatsapp_instancias")
    .update({
      status: nextStatus,
      last_status_check_at: new Date().toISOString(),
    })
    .eq("id", inst.id);

  await supabase.from("auditoria_logs").insert({
    ator_id: adminCheck.userId,
    ator_role: adminCheck.role,
    acao: "CONNECT_WHATSAPP_INSTANCE",
    entidade: "whatsapp_instancias",
    identificador_entidade: inst.id,
    metadados: { webhook_synced: webhookSynced, via_paircode: Boolean(phoneDigits) },
  });

  return NextResponse.json(
    {
      success: true,
      status: nextStatus,
      webhookSynced,
      transientQrcode: conn.data?.instance?.qrcode || null,
      transientPaircode: conn.data?.instance?.paircode || null,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
