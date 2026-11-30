import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

interface ProfessorFeedRow {
  id: string;
  aula_id: string;
  turma_id: string | null;
  professor_id: string;
  nota: number | null;
  comentario: string | null;
  status: string;
  created_at: string;
  aulas: { id: string; titulo: string; data: string; horario: string } | null;
  turmas: { id: string; nome: string } | null;
}

export async function GET() {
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

    // Valida perfil e papel do professor
    const { data: profile } = await supabase
      .from("perfis")
      .select("id, role, status")
      .eq("id", user.id)
      .single();

    if (!profile || profile.role !== "professor" || profile.status !== "ativo") {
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

    // Busca avaliações válidas do professor (sem dados pessoais do aluno)
    const { data: rows, error: queryError } = await supabase
      .from("avaliacoes_aulas")
      .select(`
        id,
        aula_id,
        turma_id,
        professor_id,
        nota,
        comentario,
        status,
        created_at,
        aulas ( id, titulo, data, horario ),
        turmas ( id, nome )
      `)
      .eq("professor_id", professorId)
      .neq("status", "invalidada")
      .order("created_at", { ascending: false });

    if (queryError) {
      console.error("[api/professor/avaliacoes] Erro query:", queryError);
      return NextResponse.json(
        { error: "Erro ao consultar avaliações" },
        { status: 500 }
      );
    }

    const rawList = rows || [];

    // Cálculo das métricas
    const distribuicao: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    let soma = 0;
    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    let soma30 = 0;
    let count30 = 0;

    const feedbacks = ((rawList as unknown as ProfessorFeedRow[]) || []).map((item) => {
      const n = (item.nota !== null && item.nota !== undefined && item.nota >= 1 && item.nota <= 5 ? item.nota : 5) as 1 | 2 | 3 | 4 | 5;
      distribuicao[n] = (distribuicao[n] || 0) + 1;
      soma += n;

      const itemDate = new Date(item.created_at);
      if (itemDate >= thirtyDaysAgo) {
        soma30 += n;
        count30++;
      }

      return {
        id: item.id,
        aulaId: item.aula_id,
        aulaTitulo: item.aulas?.titulo || "Aula",
        aulaData: item.aulas?.data || "",
        aulaHorario: item.aulas?.horario || "",
        turmaId: item.turma_id,
        turmaNome: item.turmas?.nome || "Turma",
        nota: n,
        comentario: item.comentario || null,
        data: item.created_at,
      };
    });

    const total = feedbacks.length;
    const mediaGeral = total > 0 ? Number((soma / total).toFixed(1)) : 0;
    const media30Dias = count30 > 0 ? Number((soma30 / count30).toFixed(1)) : mediaGeral;

    return NextResponse.json({
      success: true,
      metricas: {
        total,
        mediaGeral,
        media30Dias,
        distribuicao,
      },
      feedbacks,
    });
  } catch (err: unknown) {
    console.error("[api/professor/avaliacoes] Exceção:", err);
    return NextResponse.json(
      { error: "Erro interno do servidor" },
      { status: 500 }
    );
  }
}
