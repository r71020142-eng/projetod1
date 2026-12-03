import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { enfileirarAtualizacaoZoomAlunos } from "./automations";
import { enfileirarMensagemWhatsapp } from "./outbox";
import { normalizePhoneE164, phonesMatch } from "./phone";
import { isExplicitOptOutCommand, parseZoomReplyCommand } from "./zoom";

export interface UazapiWebhookIncomingPayload {
  EventType?: string;
  event_id?: string;
  owner?: string;
  token?: string;
  BaseUrl?: string;
  instanceName?: string;
  message?: {
    id?: string;
    messageid?: string;
    chatid?: string;
    sender?: string;
    sender_pn?: string;
    senderName?: string;
    fromMe?: boolean;
    wasSentByApi?: boolean;
    isGroup?: boolean;
    messageType?: string;
    text?: string;
    content?: unknown;
  };
  instance?: {
    name?: string;
    status?: string;
    lastDisconnectReason?: string;
  };
}

function extractMessageText(message: UazapiWebhookIncomingPayload["message"]): string {
  if (!message) return "";
  if (typeof message.text === "string" && message.text.trim()) {
    return message.text;
  }
  if (
    message.content &&
    typeof message.content === "object" &&
    "text" in message.content &&
    typeof (message.content as { text?: unknown }).text === "string"
  ) {
    return (message.content as { text: string }).text;
  }
  return "";
}

function extractSenderPhoneE164(message: UazapiWebhookIncomingPayload["message"]): string | null {
  if (!message) return null;
  const candidates = [message.sender_pn, message.sender, message.chatid];
  for (const raw of candidates) {
    if (!raw || raw.includes("@g.us")) continue;
    const norm = normalizePhoneE164(raw);
    if (norm) return norm;
  }
  return null;
}

export function buildWebhookDedupeKey(payload: UazapiWebhookIncomingPayload): string {
  const evt = payload.EventType || "unknown";
  if (evt === "messages" && payload.message) {
    const extId = payload.message.messageid || payload.message.id;
    if (extId) return `msg:${extId}`;
  }
  if (evt === "connection" && payload.event_id) {
    return `conn:${payload.event_id}`;
  }
  const fallback = `${evt}:${payload.instance?.status || ""}:${payload.message?.chatid || ""}:${extractMessageText(payload.message).slice(0, 40)}`;
  return `evt:${Buffer.from(fallback).toString("base64url").slice(0, 64)}`;
}

export async function processarEventoWebhookUazapi(params: {
  supabase: SupabaseClient;
  instanciaId: string;
  payload: UazapiWebhookIncomingPayload;
  overrideGlobalActive?: boolean;
}): Promise<{
  status: "processed" | "ignored" | "failed";
  reason: string;
  duplicate?: boolean;
}> {
  const { supabase, instanciaId, payload } = params;
  const eventType = payload.EventType || "unknown";
  const dedupeKey = buildWebhookDedupeKey(payload);
  const msgText = extractMessageText(payload.message);
  const senderPhone = extractSenderPhoneE164(payload.message);

  // 1. Deduplicação durável antes de executar efeitos colaterais
  const { error: insertErr } = await supabase.from("whatsapp_webhook_eventos").insert({
    dedupe_key: dedupeKey,
    event_type: eventType,
    instancia_id: instanciaId,
    remetente_e164: senderPhone,
    message_id_externo: payload.message?.messageid || payload.message?.id || null,
    from_me: Boolean(payload.message?.fromMe),
    was_sent_by_api: Boolean(payload.message?.wasSentByApi),
    resumo_comando: msgText ? msgText.slice(0, 80) : eventType,
    status_processamento: "queued",
  });

  if (insertErr) {
    if (insertErr.code === "23505") {
      return { status: "ignored", reason: "evento_duplicado", duplicate: true };
    }
    throw new Error(`Falha ao gravar evento webhook: ${insertErr.message}`);
  }

  const finalizeEvent = async (
    statusProcessamento: "processed" | "ignored" | "failed",
    motivo: string
  ) => {
    await supabase
      .from("whatsapp_webhook_eventos")
      .update({
        status_processamento: statusProcessamento,
        motivo_resultado: motivo,
        processado_em: new Date().toISOString(),
      })
      .eq("dedupe_key", dedupeKey);

    return { status: statusProcessamento, reason: motivo };
  };

  // 2. Evento connection: sincroniza estado da instância conectada
  if (eventType === "connection") {
    const allowed = new Set(["disconnected", "connecting", "connected", "hibernated"]);
    const nextStatus = payload.instance?.status;
    if (nextStatus && allowed.has(nextStatus)) {
      await supabase
        .from("whatsapp_instancias")
        .update({
          status: nextStatus,
          last_disconnect_reason: payload.instance?.lastDisconnectReason || null,
          last_status_check_at: new Date().toISOString(),
        })
        .eq("id", instanciaId);
      return finalizeEvent("processed", `connection_status_${nextStatus}`);
    }
    return finalizeEvent("ignored", "connection_status_nao_mapeado");
  }

  // 3. Apenas processa evento messages fora de loop
  if (eventType !== "messages" || !payload.message) {
    return finalizeEvent("ignored", "evento_nao_tratado");
  }

  if (payload.message.wasSentByApi || payload.message.fromMe) {
    return finalizeEvent("ignored", "mensagem_enviada_pela_propria_instancia");
  }

  if (payload.message.isGroup || !senderPhone) {
    return finalizeEvent("ignored", "grupo_ou_remetente_invalido");
  }

  // 4. Fluxo PARAR / Descadastro explícito (opt-out do aluno)
  if (isExplicitOptOutCommand(msgText)) {
    const { data: alunosAtivos } = await supabase
      .from("alunos")
      .select("id, nome_completo, telefone, aceitou_whatsapp, whatsapp_opt_out")
      .eq("status", "ativo")
      .not("telefone", "is", null);

    const matchedAlunos = (alunosAtivos || []).filter((a) =>
      phonesMatch(a.telefone, senderPhone)
    );

    if (matchedAlunos.length === 0) {
      return finalizeEvent("ignored", "opt_out_remetente_nao_cadastrado");
    }

    const nowIso = new Date().toISOString();
    for (const alu of matchedAlunos) {
      await supabase
        .from("alunos")
        .update({
          aceitou_whatsapp: false,
          whatsapp_opt_out: true,
          whatsapp_opt_out_em: nowIso,
        })
        .eq("id", alu.id);

      // Cancela envios automáticos pendentes desse aluno
      await supabase
        .from("whatsapp_mensagens_fila")
        .update({
          estado: "cancelled",
          falha_permanente: true,
          erro_sanitizado: "opt_out_solicitado_por_whatsapp",
        })
        .eq("destinatario_id", alu.id)
        .eq("destinatario_tipo", "aluno")
        .eq("estado", "pending");

      await supabase.from("auditoria_logs").insert({
        ator_id: null,
        ator_role: "aluno_whatsapp",
        acao: "WHATSAPP_OPT_OUT",
        entidade: "alunos",
        identificador_entidade: alu.id,
        valores_anteriores: { aceitou_whatsapp: alu.aceitou_whatsapp, whatsapp_opt_out: alu.whatsapp_opt_out },
        valores_posteriores: { aceitou_whatsapp: false, whatsapp_opt_out: true },
        metadados: { origem: "webhook_parar" },
      });
    }

    return finalizeEvent("processed", `opt_out_registrado:${matchedAlunos.length}`);
  }

  // 5. Fluxo LINK <CODIGO_DA_AULA> https://...
  if (/^\s*LINK\b/i.test(msgText)) {
    const parsedCmd = parseZoomReplyCommand(msgText);

    // Verifica se o remetente pertence a um professor ativo autorizado
    const { data: professores } = await supabase
      .from("professores")
      .select("id, nome_completo, telefone, status")
      .eq("status", "ativo")
      .not("telefone", "is", null);

    const matchedProf = (professores || []).find((p) =>
      phonesMatch(p.telefone, senderPhone)
    );

    if (!matchedProf) {
      return finalizeEvent("ignored", "remetente_nao_autorizado_para_link");
    }

    if (!parsedCmd.ok) {
      // Orienta apenas o professor autenticado com o motivo claro sem alterar nenhuma aula
      const instrucao =
        parsedCmd.reason === "invalid_zoom_url"
          ? "O link informado não é um endereço Zoom HTTPS válido (*.zoom.us). Reenvie no formato: LINK CODIGO https://us02web.zoom.us/j/..."
          : "Formato inválido. Envie no formato: LINK CODIGO https://us02web.zoom.us/j/...";

      await enfileirarMensagemWhatsapp(supabase, {
        idempotencyKey: `feedback_zoom_cmd:${dedupeKey}`,
        categoria: "lembrete_professor_zoom",
        destinatarioTipo: "professor",
        destinatarioId: matchedProf.id,
        destinatarioNome: matchedProf.nome_completo,
        telefoneE164: senderPhone,
        mensagem: instrucao,
      });

      return finalizeEvent("failed", parsedCmd.reason);
    }

    // Localiza a aula pelo código curto exato
    const { data: aulasCorrespondentes } = await supabase
      .from("aulas")
      .select("id, status, fim_em")
      .eq("codigo_whatsapp", parsedCmd.codigoAula);

    if (!aulasCorrespondentes || aulasCorrespondentes.length === 0) {
      return finalizeEvent("failed", "codigo_aula_nao_encontrado");
    }

    if (aulasCorrespondentes.length > 1) {
      return finalizeEvent("failed", "codigo_aula_ambiguo");
    }

    const alvoAula = aulasCorrespondentes[0];

    const { data: saveResult, error: rpcErr } = await supabase.rpc(
      "salvar_link_zoom_via_whatsapp",
      {
        p_aula_id: alvoAula.id,
        p_professor_id: matchedProf.id,
        p_meeting_url: parsedCmd.url,
        p_origem_evento_id: dedupeKey,
      }
    );

    if (rpcErr || !saveResult?.updated) {
      const reason = rpcErr?.message || saveResult?.reason || "falha_validacao_aula";
      if (reason === "professor_nao_vinculado") {
        return finalizeEvent("ignored", "professor_nao_vinculado");
      }
      return finalizeEvent("failed", String(reason));
    }

    // Dispara imediatamente aos alunos matriculados o link cadastrado (idempotente)
    await enfileirarAtualizacaoZoomAlunos(supabase, {
      aulaId: alvoAula.id,
      meetingUrl: parsedCmd.url,
      overrideGlobalActive: params.overrideGlobalActive,
    });

    await enfileirarMensagemWhatsapp(supabase, {
      idempotencyKey: `confirm_zoom_prof:${dedupeKey}`,
      categoria: "lembrete_professor_zoom",
      destinatarioTipo: "professor",
      destinatarioId: matchedProf.id,
      destinatarioNome: matchedProf.nome_completo,
      telefoneE164: senderPhone,
      entidadeOrigem: "aulas",
      entidadeOrigemId: alvoAula.id,
      mensagem: `Link da aula ${parsedCmd.codigoAula} salvo com sucesso e encaminhado aos alunos elegíveis.`,
    });

    return finalizeEvent("processed", `zoom_salvo:${alvoAula.id}`);
  }

  // Não processa comandos arbitrários recebidos por WhatsApp
  return finalizeEvent("ignored", "mensagem_sem_acao_automatizada");
}
