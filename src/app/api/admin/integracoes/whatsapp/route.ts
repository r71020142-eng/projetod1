import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  getProviderConfigSummary,
  requireActiveAdmin,
} from "@/lib/whatsapp/adminAuth";
import { isValidE164, maskPhoneForDisplay, normalizePhoneE164 } from "@/lib/whatsapp/phone";
import {
  WhatsappEligibilityIssue,
  WhatsappSafeInstance,
  WhatsappSchedulerStatus,
} from "@/lib/whatsapp/types";

export const dynamic = "force-dynamic";

function projectSafeInstance(row: Record<string, unknown> | null): WhatsappSafeInstance | null {
  if (!row) return null;
  return {
    id: String(row.id),
    provider: String(row.provider || "whatsapi_uazapi"),
    instanceName: String(row.instance_name || "JunoAcademy"),
    serverUrl: String(row.server_url || ""),
    status: (row.status as WhatsappSafeInstance["status"]) || "disconnected",
    connectedNumber: row.connected_number ? String(row.connected_number) : null,
    profileName: row.profile_name ? String(row.profile_name) : null,
    isBusiness: typeof row.is_business === "boolean" ? row.is_business : null,
    lastDisconnectReason: row.last_disconnect_reason ? String(row.last_disconnect_reason) : null,
    lastStatusCheckAt: row.last_status_check_at ? String(row.last_status_check_at) : null,
    webhookEnabled: Boolean(row.webhook_enabled),
    webhookEvents: Array.isArray(row.webhook_events) ? (row.webhook_events as string[]) : [],
    webhookHealth: (row.webhook_health_json as Record<string, unknown>) || null,
    updatedAt: String(row.updated_at || new Date().toISOString()),
  };
}

export async function GET(request: NextRequest) {
  const adminCheck = await requireActiveAdmin();
  if (!adminCheck.ok) {
    return NextResponse.json({ error: adminCheck.error }, { status: adminCheck.status });
  }

  const supabase = createAdminClient();
  if (!supabase) {
    return NextResponse.json({ error: "Banco administrativo indisponível." }, { status: 500 });
  }

  const estadoFiltro = request.nextUrl.searchParams.get("estado") || "todos";
  const providerStatus = getProviderConfigSummary();

  // Seleção estritamente sem token_encrypted ou webhook_secret_*
  const [
    { data: instRow },
    { data: globalRow },
    { data: autoRows },
    { data: alunosRows },
    { data: webhookRows },
    { data: schedulerRpc, error: schedulerErr },
  ] =
    await Promise.all([
      supabase
        .from("whatsapp_instancias")
        .select(
          "id, provider, instance_name, server_url, status, connected_number, profile_name, is_business, last_disconnect_reason, last_status_check_at, webhook_enabled, webhook_events, webhook_health_json, updated_at"
        )
        .eq("ativa", true)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      supabase
        .from("whatsapp_configuracoes_globais")
        .select("integracao_ativa, max_envios_por_segundo, updated_at")
        .eq("id", 1)
        .maybeSingle(),
      supabase
        .from("whatsapp_automacoes_config")
        .select("*")
        .order("categoria", { ascending: true }),
      supabase
        .from("alunos")
        .select("id, nome_completo, telefone, status, aceitou_whatsapp, whatsapp_opt_out")
        .eq("status", "ativo"),
      supabase
        .from("whatsapp_webhook_eventos")
        .select("id, event_type, status_processamento, motivo_resultado, resumo_comando, recebido_em, processado_em")
        .order("recebido_em", { ascending: false })
        .limit(20),
      supabase.rpc("obter_estado_agendador_whatsapp"),
    ]);

  const rawScheduler =
    !schedulerErr && schedulerRpc && typeof schedulerRpc === "object"
      ? (schedulerRpc as Record<string, unknown>)
      : null;

  const schedulerStatus: WhatsappSchedulerStatus | null = rawScheduler
    ? {
        scheduled: Boolean(rawScheduler.scheduled),
        jobname: String(rawScheduler.jobname || "w1-whatsapp-process-5min"),
        schedule: String(rawScheduler.schedule || "*/5 * * * *"),
        active: Boolean(rawScheduler.active),
        vaultSecretConfigured: Boolean(rawScheduler.vaultSecretConfigured),
        toleranceMinutes: Number(rawScheduler.toleranceMinutes || 5),
        recentRuns: Array.isArray(rawScheduler.recentRuns)
          ? (rawScheduler.recentRuns as Array<Record<string, unknown>>).map((r) => ({
              status: String(r.status || ""),
              startTime: r.startTime ? String(r.startTime) : null,
              endTime: r.endTime ? String(r.endTime) : null,
            }))
          : [],
      }
    : null;

  let msgQuery = supabase
    .from("whatsapp_mensagens_fila")
    .select(
      "id, categoria, destinatario_tipo, destinatario_nome, telefone_e164, entidade_origem, estado, tentativas, max_tentativas, agendado_para, enviado_em, provider_message_id, erro_sanitizado, falha_permanente, created_at"
    )
    .order("created_at", { ascending: false })
    .limit(60);

  if (["pending", "processing", "sent", "failed", "cancelled"].includes(estadoFiltro)) {
    msgQuery = msgQuery.eq("estado", estadoFiltro);
  }

  const { data: msgRows } = await msgQuery;

  const pendenciasElegibilidade: WhatsappEligibilityIssue[] = [];
  let totalElegiveis = 0;

  for (const a of alunosRows || []) {
    const e164 = normalizePhoneE164(a.telefone);
    const hasPhone = isValidE164(e164);

    if (a.whatsapp_opt_out) {
      pendenciasElegibilidade.push({
        id: a.id,
        nome: a.nome_completo,
        motivo: "opt_out",
        telefoneMasked: maskPhoneForDisplay(a.telefone),
      });
    } else if (!a.aceitou_whatsapp) {
      pendenciasElegibilidade.push({
        id: a.id,
        nome: a.nome_completo,
        motivo: "sem_consentimento",
        telefoneMasked: maskPhoneForDisplay(a.telefone),
      });
    } else if (!hasPhone) {
      pendenciasElegibilidade.push({
        id: a.id,
        nome: a.nome_completo,
        motivo: "telefone_invalido",
        telefoneMasked: maskPhoneForDisplay(a.telefone),
      });
    } else {
      totalElegiveis++;
    }
  }

  return NextResponse.json(
    {
      providerStatus,
      schedulerStatus,
      globalConfig: {
        integracaoAtiva: Boolean(globalRow?.integracao_ativa),
        maxEnviosPorSegundo: Number(globalRow?.max_envios_por_segundo || 5),
        updatedAt: globalRow?.updated_at || null,
      },
      instance: projectSafeInstance(instRow as Record<string, unknown> | null),
      automacoes: (autoRows || []).map((r) => ({
        categoria: r.categoria,
        nomeExibicao: r.nome_exibicao,
        descricao: r.descricao,
        ativo: Boolean(r.ativo),
        antecedenciaMinutos: Number(r.antecedencia_minutos || 0),
        horarioEnvioLocal: r.horario_envio_local || null,
        templateMensagem: r.template_mensagem,
        updatedAt: r.updated_at,
      })),
      mensagens: (msgRows || []).map((m) => ({
        id: m.id,
        categoria: m.categoria,
        destinatarioTipo: m.destinatario_tipo,
        destinatarioNome: m.destinatario_nome,
        telefoneMasked: maskPhoneForDisplay(m.telefone_e164),
        entidadeOrigem: m.entidade_origem,
        estado: m.estado,
        tentativas: m.tentativas,
        maxTentativas: m.max_tentativas,
        agendadoPara: m.agendado_para,
        enviadoEm: m.enviado_em,
        providerMessageId: m.provider_message_id,
        erroSanitizado: m.erro_sanitizado,
        falhaPermanente: m.falha_permanente,
        createdAt: m.created_at,
      })),
      elegibilidade: {
        totalAlunosAtivos: (alunosRows || []).length,
        totalElegiveis,
        issues: pendenciasElegibilidade,
      },
      webhookEventos: webhookRows || [],
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export async function PATCH(request: NextRequest) {
  const adminCheck = await requireActiveAdmin();
  if (!adminCheck.ok) {
    return NextResponse.json({ error: adminCheck.error }, { status: adminCheck.status });
  }

  const supabase = createAdminClient();
  if (!supabase) {
    return NextResponse.json({ error: "Banco administrativo indisponível." }, { status: 500 });
  }

  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) {
    return NextResponse.json({ error: "Payload inválido." }, { status: 400 });
  }

  // 1. Atualização de configuração global
  if (body.scope === "global") {
    const integracaoAtiva =
      typeof body.integracaoAtiva === "boolean" ? body.integracaoAtiva : undefined;
    const maxEnvios =
      typeof body.maxEnviosPorSegundo === "number"
        ? Math.min(Math.max(Math.round(body.maxEnviosPorSegundo), 1), 10)
        : undefined;

    if (integracaoAtiva === undefined && maxEnvios === undefined) {
      return NextResponse.json({ error: "Nenhum campo válido informado." }, { status: 400 });
    }

    const updateData: Record<string, unknown> = { atualizado_por: adminCheck.userId };
    if (integracaoAtiva !== undefined) updateData.integracao_ativa = integracaoAtiva;
    if (maxEnvios !== undefined) updateData.max_envios_por_segundo = maxEnvios;

    const { error } = await supabase
      .from("whatsapp_configuracoes_globais")
      .update(updateData)
      .eq("id", 1);

    if (error) {
      return NextResponse.json({ error: "Erro ao salvar configuração global." }, { status: 500 });
    }

    await supabase.from("auditoria_logs").insert({
      ator_id: adminCheck.userId,
      ator_role: adminCheck.role,
      acao: "UPDATE_WHATSAPP_GLOBAL",
      entidade: "whatsapp_configuracoes_globais",
      identificador_entidade: "1",
      valores_posteriores: updateData,
    });

    return NextResponse.json({ success: true });
  }

  // 2. Atualização de categoria específica de automação
  if (body.scope === "categoria") {
    const categoria = typeof body.categoria === "string" ? body.categoria : "";
    const categoriasPermitidas = new Set([
      "lembrete_professor_zoom",
      "lembrete_aluno_aula",
      "aviso_professor_nova_aula",
      "aviso_aluno_nova_aula",
      "aviso_novo_material",
      "aniversario_aluno",
      "marco_mensal_aluno",
    ]);

    if (!categoriasPermitidas.has(categoria)) {
      return NextResponse.json({ error: "Categoria de automação inválida." }, { status: 400 });
    }

    const updatePayload: Record<string, unknown> = { atualizado_por: adminCheck.userId };

    if (typeof body.ativo === "boolean") {
      updatePayload.ativo = body.ativo;
    }

    if (body.antecedenciaMinutos !== undefined) {
      const mins = Number(body.antecedenciaMinutos);
      if (!Number.isFinite(mins) || mins < 0 || mins > 1440) {
        return NextResponse.json(
          { error: "Antecedência deve estar entre 0 e 1440 minutos." },
          { status: 400 }
        );
      }
      updatePayload.antecedencia_minutos = Math.round(mins);
    }

    if (body.horarioEnvioLocal !== undefined) {
      if (body.horarioEnvioLocal === null || body.horarioEnvioLocal === "") {
        updatePayload.horario_envio_local = null;
      } else {
        const hhmm = String(body.horarioEnvioLocal).trim();
        if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(hhmm)) {
          return NextResponse.json(
            { error: "Horário inválido. Utilize o formato HH:mm (ex.: 09:00)." },
            { status: 400 }
          );
        }
        updatePayload.horario_envio_local = hhmm;
      }
    }

    if (body.templateMensagem !== undefined) {
      const msg = String(body.templateMensagem).trim();
      if (msg.length < 10 || msg.length > 1000) {
        return NextResponse.json(
          { error: "Mensagem deve ter entre 10 e 1000 caracteres." },
          { status: 400 }
        );
      }
      updatePayload.template_mensagem = msg;
    }

    const { error } = await supabase
      .from("whatsapp_automacoes_config")
      .update(updatePayload)
      .eq("categoria", categoria);

    if (error) {
      return NextResponse.json({ error: "Erro ao atualizar regra de automação." }, { status: 500 });
    }

    await supabase.from("auditoria_logs").insert({
      ator_id: adminCheck.userId,
      ator_role: adminCheck.role,
      acao: "UPDATE_WHATSAPP_AUTOMACAO",
      entidade: "whatsapp_automacoes_config",
      identificador_entidade: categoria,
      valores_posteriores: {
        ativo: updatePayload.ativo,
        antecedencia_minutos: updatePayload.antecedencia_minutos,
        horario_envio_local: updatePayload.horario_envio_local,
      },
    });

    return NextResponse.json({ success: true });
  }

  return NextResponse.json({ error: "Escopo de atualização inválido." }, { status: 400 });
}
