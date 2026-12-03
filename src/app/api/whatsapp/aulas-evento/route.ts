import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  enfileirarAtualizacaoZoomAlunos,
  enfileirarAvisoAlunosAula,
  enfileirarAvisoProfessorAula,
  enfileirarLembretesAulasProgramadas,
} from "@/lib/whatsapp/automations";
import { processarFilaWhatsapp } from "@/lib/whatsapp/outbox";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  let userId: string | null = null;
  try {
    const serverClient = createServerSupabaseClient();
    if (!serverClient) {
      return NextResponse.json({ error: "Autenticação indisponível." }, { status: 500 });
    }

    const {
      data: { user },
    } = await serverClient.auth.getUser();
    userId = user?.id ?? null;
  } catch {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  if (!userId) {
    return NextResponse.json({ error: "Não autenticado." }, { status: 401 });
  }

  const supabase = createAdminClient();
  if (!supabase) {
    return NextResponse.json({ error: "Banco administrativo indisponível." }, { status: 500 });
  }

  const { data: perfil } = await supabase
    .from("perfis")
    .select("id, role, status, professor_id")
    .eq("id", userId)
    .maybeSingle();

  const isActiveAdmin = perfil?.role === "admin" && perfil?.status === "ativo";
  const isActiveProf = perfil?.role === "professor" && perfil?.status === "ativo" && Boolean(perfil?.professor_id);
  if (!isActiveAdmin && !isActiveProf) {
    return NextResponse.json({ error: "Permissão insuficiente." }, { status: 403 });
  }

  const body = (await request.json().catch(() => null)) as {
    aulaId?: unknown;
    aulaIds?: unknown;
    tipoEvento?: unknown;
    meetingUrlAtualizado?: unknown;
  } | null;

  const rawIds = [
    ...(typeof body?.aulaId === "string" ? [body.aulaId] : []),
    ...(Array.isArray(body?.aulaIds) ? body.aulaIds.filter((x): x is string => typeof x === "string") : []),
  ];
  const uniqueIds = Array.from(new Set(rawIds.map((s) => s.trim()).filter(Boolean))).slice(0, 12);

  if (uniqueIds.length === 0) {
    return NextResponse.json({ error: "Informe ao menos um aulaId válido." }, { status: 400 });
  }

  const tipoEvento = body?.tipoEvento === "alterada" ? "alterada" : "criada";
  const meetingUrlAtualizado =
    typeof body?.meetingUrlAtualizado === "string" ? body.meetingUrlAtualizado.trim() : "";

  let query = supabase.from("aulas").select("id, professor_id").in("id", uniqueIds);
  if (!isActiveAdmin && isActiveProf && perfil?.professor_id) {
    query = query.eq("professor_id", perfil.professor_id);
  }

  const { data: aulasRows } = await query;
  const authorizedIds = (aulasRows || []).map((r) => r.id);

  if (authorizedIds.length === 0) {
    return NextResponse.json({ error: "Nenhuma aula autorizada encontrada." }, { status: 404 });
  }

  let avisosProfessor = 0;
  let avisosAlunos = 0;
  let zoomUpdates = 0;

  // Em séries extensas, notifica professor sobre a primeira aula para evitar spam repetitivo,
  // e avisa alunos sobre o agendamento completo (ou até o limite seguro do lote).
  for (let i = 0; i < authorizedIds.length; i++) {
    const id = authorizedIds[i];
    if (i === 0) {
      avisosProfessor += await enfileirarAvisoProfessorAula(supabase, {
        aulaId: id,
        tipoEvento,
      });
    }
    avisosAlunos += await enfileirarAvisoAlunosAula(supabase, {
      aulaId: id,
      tipoEvento,
    });
    if (tipoEvento === "alterada" && meetingUrlAtualizado && i === 0) {
      zoomUpdates += await enfileirarAtualizacaoZoomAlunos(supabase, {
        aulaId: id,
        meetingUrl: meetingUrlAtualizado,
      });
    }
  }

  const lembretes =
    tipoEvento === "criada"
      ? await enfileirarLembretesAulasProgramadas(supabase, {
          onlyAulaIds: authorizedIds,
        })
      : { professorLembretes: 0, alunoLembretes: 0 };

  const dispatchResult = await processarFilaWhatsapp({
    supabase,
    onlyEntidadeOrigemIds: authorizedIds,
  });

  return NextResponse.json({
    ok: true,
    authorizedCount: authorizedIds.length,
    enqueued: {
      avisosProfessor,
      avisosAlunos,
      zoomUpdates,
      ...lembretes,
    },
    dispatchResult,
  });
}
