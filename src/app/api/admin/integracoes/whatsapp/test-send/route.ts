import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  getProviderConfigSummary,
  requireActiveAdmin,
} from "@/lib/whatsapp/adminAuth";
import { decryptSecret } from "@/lib/whatsapp/crypto";
import { maskPhoneForDisplay, normalizePhoneE164, toUazapiNumber } from "@/lib/whatsapp/phone";
import { enviarTextoUazapi } from "@/lib/whatsapp/uazapiClient";

export const dynamic = "force-dynamic";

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
    | { confirmacaoExplicita?: boolean; telefone?: string; mensagem?: string }
    | null;

  if (!body?.confirmacaoExplicita) {
    return NextResponse.json(
      { error: "Confirmação explícita obrigatória para envio de teste." },
      { status: 400 }
    );
  }

  const phoneE164 = normalizePhoneE164(body.telefone);
  if (!phoneE164) {
    return NextResponse.json(
      { error: "Informe um número de telefone válido com DDD e código do país (ex.: +5511999999999)." },
      { status: 400 }
    );
  }

  const texto =
    typeof body.mensagem === "string" && body.mensagem.trim().length >= 3
      ? body.mensagem.trim().slice(0, 500)
      : "Juno Academy: mensagem de teste controlada da integração WhatsApp.";

  const supabase = createAdminClient();
  if (!supabase) {
    return NextResponse.json({ error: "Banco administrativo indisponível." }, { status: 500 });
  }

  const { data: inst } = await supabase
    .from("whatsapp_instancias")
    .select("id, server_url, token_encrypted, status")
    .eq("ativa", true)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!inst || inst.status !== "connected") {
    return NextResponse.json(
      { error: "A instância WhatsApp precisa estar conectada antes de enviar mensagem de teste." },
      { status: 409 }
    );
  }

  const tokenPlain = decryptSecret(inst.token_encrypted);
  const trackId = `test_${Date.now()}`;
  const sendRes = await enviarTextoUazapi({
    serverUrl: inst.server_url,
    token: tokenPlain,
    number: toUazapiNumber(phoneE164),
    text: texto,
    trackId,
  });

  const nowIso = new Date().toISOString();
  await supabase.from("whatsapp_mensagens_fila").insert({
    idempotency_key: `manual_teste:${trackId}:${phoneE164}`,
    categoria: "envio_teste_manual",
    destinatario_tipo: "teste",
    destinatario_nome: "Teste Administrativo",
    telefone_e164: phoneE164,
    entidade_origem: "manual_teste",
    mensagem: texto,
    estado: sendRes.ok ? "sent" : "failed",
    tentativas: 1,
    max_tentativas: 1,
    agendado_para: nowIso,
    processado_em: nowIso,
    enviado_em: sendRes.ok ? nowIso : null,
    provider_message_id: sendRes.data?.messageid || sendRes.data?.id || null,
    erro_sanitizado: sendRes.ok ? null : (sendRes.error || "Falha no envio de teste").slice(0, 200),
    falha_permanente: !sendRes.ok,
  });

  await supabase.from("auditoria_logs").insert({
    ator_id: adminCheck.userId,
    ator_role: adminCheck.role,
    acao: "SEND_WHATSAPP_TEST",
    entidade: "whatsapp_mensagens_fila",
    identificador_entidade: trackId,
    valores_posteriores: {
      telefone_mascarado: maskPhoneForDisplay(phoneE164),
      enviado: sendRes.ok,
    },
  });

  if (!sendRes.ok) {
    return NextResponse.json(
      { error: sendRes.error || "Não foi possível enviar a mensagem de teste." },
      { status: sendRes.statusCode || 502 }
    );
  }

  return NextResponse.json({
    success: true,
    providerMessageId: sendRes.data?.messageid || sendRes.data?.id || null,
  });
}
