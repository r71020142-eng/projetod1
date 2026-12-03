import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { decryptSecret } from "./crypto";
import { isValidE164, toUazapiNumber } from "./phone";
import { enviarTextoUazapi, UazapiResult } from "./uazapiClient";
import { FetchLike } from "./whatsapiClient";

export interface EnqueueWhatsappInput {
  idempotencyKey: string;
  categoria: string;
  destinatarioTipo: "aluno" | "professor" | "coordenacao" | "teste";
  destinatarioId?: string | null;
  destinatarioNome?: string | null;
  telefoneE164: string;
  entidadeOrigem?: string | null;
  entidadeOrigemId?: string | null;
  mensagem: string;
  agendadoPara?: string;
  maxTentativas?: number;
  metadadosSeguros?: Record<string, unknown>;
}

export interface ClaimedQueueRow {
  id: string;
  idempotency_key: string;
  categoria: string;
  destinatario_tipo: "aluno" | "professor" | "coordenacao" | "teste";
  destinatario_id: string | null;
  destinatario_nome: string | null;
  telefone_e164: string;
  entidade_origem: string | null;
  entidade_origem_id: string | null;
  mensagem: string;
  estado: string;
  tentativas: number;
  max_tentativas: number;
  agendado_para: string;
}

export type SendTextProviderFn = (
  params: { serverUrl: string; token: string; number: string; text: string; trackId?: string },
  fetchImpl?: FetchLike
) => Promise<UazapiResult<{ id?: string; messageid?: string }>>;

export function computeRetryDelayMinutes(attemptNumber: number): number {
  const backoff = [2, 10, 30];
  return backoff[Math.min(Math.max(attemptNumber - 1, 0), backoff.length - 1)];
}

export async function enfileirarMensagemWhatsapp(
  supabase: SupabaseClient,
  input: EnqueueWhatsappInput
): Promise<{ enqueued: boolean; error?: string }> {
  if (!isValidE164(input.telefoneE164)) {
    return { enqueued: false, error: "TELEFONE_E164_INVALIDO" };
  }

  const row = {
    idempotency_key: input.idempotencyKey,
    categoria: input.categoria,
    destinatario_tipo: input.destinatarioTipo,
    destinatario_id: input.destinatarioId ?? null,
    destinatario_nome: input.destinatarioNome ?? null,
    telefone_e164: input.telefoneE164,
    entidade_origem: input.entidadeOrigem ?? null,
    entidade_origem_id: input.entidadeOrigemId ?? null,
    mensagem: input.mensagem,
    estado: "pending",
    max_tentativas: input.maxTentativas ?? 3,
    agendado_para: input.agendadoPara || new Date().toISOString(),
    metadados_seguros: input.metadadosSeguros ?? {},
  };

  const { data, error } = await supabase
    .from("whatsapp_mensagens_fila")
    .upsert(row, { onConflict: "idempotency_key", ignoreDuplicates: true })
    .select("id");

  if (error) {
    return { enqueued: false, error: error.message };
  }

  return { enqueued: Array.isArray(data) && data.length > 0 };
}

async function verificarElegibilidadeAntesDoEnvio(
  supabase: SupabaseClient,
  row: ClaimedQueueRow
): Promise<{ eligible: boolean; reason?: string }> {
  if (!isValidE164(row.telefone_e164)) {
    return { eligible: false, reason: "telefone_e164_invalido" };
  }

  if (row.destinatario_tipo === "aluno" && row.destinatario_id) {
    const { data: aluno } = await supabase
      .from("alunos")
      .select("status, aceitou_whatsapp, whatsapp_opt_out")
      .eq("id", row.destinatario_id)
      .maybeSingle();

    if (!aluno || aluno.status !== "ativo") {
      return { eligible: false, reason: "aluno_inativo_ou_ausente" };
    }
    if (!aluno.aceitou_whatsapp || aluno.whatsapp_opt_out) {
      return { eligible: false, reason: "aluno_sem_consentimento_ou_opt_out" };
    }
  }

  if (row.destinatario_tipo === "professor" && row.destinatario_id) {
    const { data: prof } = await supabase
      .from("professores")
      .select("status, whatsapp_opt_out")
      .eq("id", row.destinatario_id)
      .maybeSingle();

    if (!prof || prof.status !== "ativo") {
      return { eligible: false, reason: "professor_inativo_ou_ausente" };
    }
    if (prof.whatsapp_opt_out) {
      return { eligible: false, reason: "professor_opt_out" };
    }
  }

  return { eligible: true };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function processarFilaWhatsapp(options: {
  supabase: SupabaseClient;
  now?: Date;
  batchSize?: number;
  throttleMs?: number;
  onlyEntidadeOrigemIds?: string[];
  overrideGlobalActive?: boolean;
  overrideInstance?: { id: string; server_url: string; token_encrypted: string; status: string };
  sendTextImpl?: SendTextProviderFn;
  decryptTokenImpl?: (encrypted: string) => string;
}): Promise<{
  skipped: boolean;
  reason?: string;
  claimed: number;
  sent: number;
  retried: number;
  failed: number;
  cancelled: number;
}> {
  const {
    supabase,
    now = new Date(),
    batchSize = 20,
    throttleMs,
    onlyEntidadeOrigemIds,
    overrideGlobalActive,
    overrideInstance,
    sendTextImpl = enviarTextoUazapi,
    decryptTokenImpl = decryptSecret,
  } = options;

  // 1. Verifica flag global e instância conectada
  const [{ data: globalCfg }, { data: instRow }] = await Promise.all([
    supabase
      .from("whatsapp_configuracoes_globais")
      .select("integracao_ativa, max_envios_por_segundo")
      .eq("id", 1)
      .maybeSingle(),
    overrideInstance
      ? Promise.resolve({ data: overrideInstance })
      : supabase
          .from("whatsapp_instancias")
          .select("id, server_url, token_encrypted, status")
          .eq("ativa", true)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
  ]);

  const effectiveActive =
    overrideGlobalActive !== undefined ? overrideGlobalActive : Boolean(globalCfg?.integracao_ativa);
  const inst = instRow;

  if (!effectiveActive) {
    return {
      skipped: true,
      reason: "INTEGRACAO_DESATIVADA",
      claimed: 0,
      sent: 0,
      retried: 0,
      failed: 0,
      cancelled: 0,
    };
  }

  if (!inst || inst.status !== "connected") {
    return {
      skipped: true,
      reason: "INSTANCIA_DESCONECTADA",
      claimed: 0,
      sent: 0,
      retried: 0,
      failed: 0,
      cancelled: 0,
    };
  }

  let instanceToken: string;
  try {
    instanceToken = decryptTokenImpl(inst.token_encrypted);
  } catch {
    return {
      skipped: true,
      reason: "TOKEN_DECRYPT_FAILED",
      claimed: 0,
      sent: 0,
      retried: 0,
      failed: 0,
      cancelled: 0,
    };
  }

  // 2. Reivindica lote atômico (escopado quando solicitado por evento ou teste isolado)
  let rows: ClaimedQueueRow[] = [];
  if (onlyEntidadeOrigemIds && onlyEntidadeOrigemIds.length > 0) {
    const nowIso = now.toISOString();
    const { data: scopedRows, error: scopedErr } = await supabase
      .from("whatsapp_mensagens_fila")
      .update({
        estado: "processing",
        locked_at: nowIso,
      })
      .eq("estado", "pending")
      .in("entidade_origem_id", onlyEntidadeOrigemIds)
      .lte("agendado_para", nowIso)
      .or(`proximo_retry_em.is.null,proximo_retry_em.lte.${nowIso}`)
      .select(
        "id, idempotency_key, categoria, destinatario_tipo, destinatario_id, destinatario_nome, telefone_e164, entidade_origem, entidade_origem_id, mensagem, estado, tentativas, max_tentativas, agendado_para"
      );

    if (scopedErr) {
      throw new Error(`Erro ao reivindicar fila WhatsApp escopada: ${scopedErr.message}`);
    }
    rows = (scopedRows || []) as ClaimedQueueRow[];
  } else {
    const { data: claimedRows, error: claimErr } = await supabase.rpc(
      "reivindicar_lote_whatsapp_fila",
      {
        p_limit: Math.min(Math.max(batchSize, 1), 50),
        p_now: now.toISOString(),
      }
    );

    if (claimErr) {
      throw new Error(`Erro ao reivindicar fila WhatsApp: ${claimErr.message}`);
    }
    rows = (claimedRows || []) as ClaimedQueueRow[];
  }
  if (rows.length === 0) {
    return { skipped: false, claimed: 0, sent: 0, retried: 0, failed: 0, cancelled: 0 };
  }

  const maxPerSec = Math.min(Math.max(globalCfg?.max_envios_por_segundo || 5, 1), 10);
  const delayBetweenCalls = throttleMs ?? Math.ceil(1000 / maxPerSec);

  let sent = 0;
  let retried = 0;
  let failed = 0;
  let cancelled = 0;

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];

    // Checa consentimento/opt-out e E.164 antes do disparo real
    const check = await verificarElegibilidadeAntesDoEnvio(supabase, row);
    if (!check.eligible) {
      await supabase
        .from("whatsapp_mensagens_fila")
        .update({
          estado: "cancelled",
          falha_permanente: true,
          erro_sanitizado: check.reason || "inelegivel",
          locked_at: null,
          processado_em: new Date().toISOString(),
        })
        .eq("id", row.id);
      cancelled++;
      continue;
    }

    if (i > 0 && delayBetweenCalls > 0) {
      await sleep(delayBetweenCalls);
    }

    const res = await sendTextImpl({
      serverUrl: inst.server_url,
      token: instanceToken,
      number: toUazapiNumber(row.telefone_e164),
      text: row.mensagem,
      trackId: row.id,
    });

    const nowIso = new Date().toISOString();
    if (res.ok) {
      await supabase
        .from("whatsapp_mensagens_fila")
        .update({
          estado: "sent",
          tentativas: row.tentativas + 1,
          provider_message_id: res.data?.messageid || res.data?.id || null,
          enviado_em: nowIso,
          processado_em: nowIso,
          locked_at: null,
          erro_sanitizado: null,
        })
        .eq("id", row.id);
      sent++;
    } else {
      const nextAttempt = row.tentativas + 1;
      const canRetry = Boolean(res.temporary) && nextAttempt < row.max_tentativas;

      if (canRetry) {
        const retryMinutes = computeRetryDelayMinutes(nextAttempt);
        const nextRetryIso = new Date(Date.now() + retryMinutes * 60_000).toISOString();
        await supabase
          .from("whatsapp_mensagens_fila")
          .update({
            estado: "pending",
            tentativas: nextAttempt,
            proximo_retry_em: nextRetryIso,
            erro_sanitizado: (res.error || "Falha temporária").slice(0, 200),
            locked_at: null,
            processado_em: nowIso,
          })
          .eq("id", row.id);
        retried++;
      } else {
        await supabase
          .from("whatsapp_mensagens_fila")
          .update({
            estado: "failed",
            tentativas: nextAttempt,
            falha_permanente: !res.temporary,
            erro_sanitizado: (res.error || "Falha permanente no envio").slice(0, 200),
            locked_at: null,
            processado_em: nowIso,
          })
          .eq("id", row.id);
        failed++;
      }
    }
  }

  return {
    skipped: false,
    claimed: rows.length,
    sent,
    retried,
    failed,
    cancelled,
  };
}
