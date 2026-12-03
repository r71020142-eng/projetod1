import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { localToUtc, addMinutesToUtc } from "@/lib/dateUtils";
import {
  enfileirarAtualizacaoZoomAlunos,
  enfileirarAvisoAlunosAula,
  enfileirarAvisoProfessorAula,
  enfileirarLembretesAulasProgramadas,
} from "@/lib/whatsapp/automations";
import { processarFilaWhatsapp } from "@/lib/whatsapp/outbox";

export async function POST(request: NextRequest) {
  try {
    const supabase = createServerSupabaseClient();
    if (!supabase) {
      return NextResponse.json(
        { error: "Erro de configuração do servidor" },
        { status: 500 }
      );
    }

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Não autenticado" },
        { status: 401 }
      );
    }

    // Valida perfil e papel do professor (ou Usuário Mestre)
    const { data: profile } = await supabase
      .from("perfis")
      .select("id, role, status, is_master")
      .eq("id", user.id)
      .single();

    const isMaster = Boolean((profile as { is_master?: boolean } | null)?.is_master);
    if (!profile || (profile.role !== "professor" && !isMaster) || profile.status !== "ativo") {
      return NextResponse.json(
        { error: "Acesso restrito a professores ativos" },
        { status: 403 }
      );
    }

    // Obtém professor_id
    const { data: professorRow } = await supabase
      .from("professores")
      .select("id, status")
      .eq("perfil_id", user.id)
      .single();

    if (!professorRow || professorRow.status !== "ativo") {
      return NextResponse.json(
        { error: "Registro de docente ativo não encontrado" },
        { status: 403 }
      );
    }

    const professorId = professorRow.id;
    const body = await request.json();
    const {
      turmaId,
      titulo,
      data,
      horario,
      duracaoMinutos = 50,
      linkZoom,
      observacoes,
      tipo = "regular",
      confirmarConflito = false,
    } = body;

    if (!turmaId || !titulo || !data || !horario) {
      return NextResponse.json(
        { error: "Campos obrigatórios: turmaId, titulo, data, horario" },
        { status: 400 }
      );
    }

    // Valida vínculo do professor com a turma
    const { data: hasTurma, error: turmaCheckError } = await supabase.rpc(
      "professor_has_turma",
      { p_turma_id: turmaId }
    );

    if (turmaCheckError || !hasTurma) {
      return NextResponse.json(
        { error: "Você só pode agendar aulas para suas próprias turmas" },
        { status: 403 }
      );
    }

    // Validação de link do Zoom
    let meetingUrlSanitized: string | null = null;
    if (linkZoom && typeof linkZoom === "string" && linkZoom.trim()) {
      const trimmed = linkZoom.trim();
      if (!trimmed.startsWith("https://")) {
        return NextResponse.json(
          { error: "O link da aula deve ser um endereço HTTPS válido" },
          { status: 400 }
        );
      }
      try {
        const parsedUrl = new URL(trimmed);
        const host = parsedUrl.hostname.toLowerCase();
        if (!host.endsWith("zoom.us")) {
          return NextResponse.json(
            { error: "O link da reunião deve ser do domínio oficial do Zoom (*.zoom.us)" },
            { status: 400 }
          );
        }
        meetingUrlSanitized = trimmed;
      } catch {
        return NextResponse.json(
          { error: "URL do Zoom inválida" },
          { status: 400 }
        );
      }
    }

    // Conversão de horários para UTC
    const inicioUtc = localToUtc(data, horario);
    const fimUtc = addMinutesToUtc(inicioUtc, Number(duracaoMinutos) || 50);

    // Validação de conflito no backend via RPC
    const { data: conflitoCheck, error: conflitoRpcError } = await supabase.rpc(
      "verificar_conflitos_aula",
      {
        p_turma_id: turmaId,
        p_professor_id: professorId,
        p_inicio_em: inicioUtc,
        p_fim_em: fimUtc,
      }
    );

    if (conflitoRpcError) {
      console.error("[API Professor Agenda] Erro ao verificar conflitos:", conflitoRpcError);
    }

    if (conflitoCheck?.tem_conflito && !confirmarConflito) {
      return NextResponse.json(
        {
          temConflito: true,
          conflitosProfessor: conflitoCheck.conflitos_professor || [],
          conflitosAlunos: conflitoCheck.conflitos_alunos || [],
          message: "Conflito de horário detectado. Confirme se deseja agendar mesmo assim.",
        },
        { status: 409 }
      );
    }

    // Executa RPC transacional agendar_aula
    const { data: aulaId, error: agendarError } = await supabase.rpc(
      "agendar_aula",
      {
        p_turma_id: turmaId,
        p_professor_id: professorId,
        p_titulo: titulo,
        p_inicio_em: inicioUtc,
        p_fim_em: fimUtc,
        p_meeting_url: meetingUrlSanitized,
        p_observacoes: observacoes || null,
        p_serie_id: null,
        p_tipo: tipo,
        p_confirmar_conflito: Boolean(confirmarConflito),
      }
    );

    if (agendarError) {
      return NextResponse.json(
        { error: agendarError.message },
        { status: 400 }
      );
    }

    if (aulaId) {
      try {
        const adminClient = createAdminClient();
        if (adminClient) {
          const aulaIdStr = String(aulaId);
          await enfileirarAvisoProfessorAula(adminClient, {
            aulaId: aulaIdStr,
            tipoEvento: "criada",
          });
          await enfileirarAvisoAlunosAula(adminClient, {
            aulaId: aulaIdStr,
            tipoEvento: "criada",
          });
          await enfileirarLembretesAulasProgramadas(adminClient, {
            onlyAulaIds: [aulaIdStr],
          });
          await processarFilaWhatsapp({
            supabase: adminClient,
            onlyEntidadeOrigemIds: [aulaIdStr],
          });
        }
      } catch {
        // Falha isolada de fila WhatsApp nunca bloqueia agendamento
      }
    }

    return NextResponse.json(
      {
        success: true,
        aulaId,
        conflitoConfirmado: Boolean(confirmarConflito),
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Erro interno ao agendar aula";
    return NextResponse.json(
      { error: message },
      { status: 500 }
    );
  }
}

export async function PUT(request: NextRequest) {
  try {
    const supabase = createServerSupabaseClient();
    if (!supabase) {
      return NextResponse.json(
        { error: "Erro de configuração do servidor" },
        { status: 500 }
      );
    }

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: "Não autenticado" }, { status: 401 });
    }

    const { data: profRow } = await supabase
      .from("professores")
      .select("id")
      .eq("perfil_id", user.id)
      .single();

    if (!profRow) {
      return NextResponse.json(
        { error: "Docente não encontrado" },
        { status: 403 }
      );
    }

    const body = await request.json();
    const { aulaId, action, motivo, linkZoom, observacoes } = body;

    if (!aulaId) {
      return NextResponse.json(
        { error: "aulaId é obrigatório" },
        { status: 400 }
      );
    }

    // Se for cancelamento
    if (action === "cancelar") {
      if (!motivo || !motivo.trim()) {
        return NextResponse.json(
          { error: "Motivo do cancelamento é obrigatório" },
          { status: 400 }
        );
      }

      const { error: cancelError } = await supabase.rpc("cancelar_aula", {
        p_aula_id: aulaId,
        p_motivo: motivo.trim(),
      });

      if (cancelError) {
        return NextResponse.json(
          { error: cancelError.message },
          { status: 400 }
        );
      }

      return NextResponse.json({ success: true, status: "cancelada" });
    }

    // Se for atualização de Zoom ou Observações
    let meetingUrlSanitized: string | null | undefined = undefined;
    if (linkZoom !== undefined) {
      if (!linkZoom || !linkZoom.trim()) {
        meetingUrlSanitized = null;
      } else {
        const trimmed = linkZoom.trim();
        if (!trimmed.startsWith("https://")) {
          return NextResponse.json(
            { error: "O link da aula deve ser um endereço HTTPS válido" },
            { status: 400 }
          );
        }
        try {
          const parsedUrl = new URL(trimmed);
          if (!parsedUrl.hostname.toLowerCase().endsWith("zoom.us")) {
            return NextResponse.json(
              { error: "O link da reunião deve ser do domínio oficial do Zoom (*.zoom.us)" },
              { status: 400 }
            );
          }
          meetingUrlSanitized = trimmed;
        } catch {
          return NextResponse.json(
            { error: "URL do Zoom inválida" },
            { status: 400 }
          );
        }
      }
    }

    const updatePayload: Record<string, string | null> = {
      updated_at: new Date().toISOString(),
    };
    if (meetingUrlSanitized !== undefined) {
      updatePayload.meeting_url = meetingUrlSanitized;
    }
    if (observacoes !== undefined) {
      updatePayload.observacoes = observacoes;
    }

    const { error: updateError } = await supabase
      .from("aulas")
      .update(updatePayload)
      .eq("id", aulaId)
      .eq("professor_id", profRow.id);

    if (updateError) {
      return NextResponse.json(
        { error: updateError.message },
        { status: 400 }
      );
    }

    if (meetingUrlSanitized) {
      try {
        const adminClient = createAdminClient();
        if (adminClient) {
          await enfileirarAtualizacaoZoomAlunos(adminClient, {
            aulaId,
            meetingUrl: meetingUrlSanitized,
          });
          await processarFilaWhatsapp({
            supabase: adminClient,
            onlyEntidadeOrigemIds: [aulaId],
          });
        }
      } catch {
        // Falha isolada não afeta atualização do link Zoom pelo docente
      }
    }

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Erro interno ao atualizar aula";
    return NextResponse.json(
      { error: message },
      { status: 500 }
    );
  }
}
