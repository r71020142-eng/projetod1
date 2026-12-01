import { NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

interface ProfessorRpcRow {
  id: string;
  aula_id: string;
  turma_id: string | null;
  aula_titulo: string;
  aula_data: string;
  aula_horario: string;
  turma_nome: string;
  nota: number | null;
  comentario: string | null;
  created_at: string;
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

    // Busca avaliações sanitizadas exclusivamente via RPC SECURITY DEFINER (anonimato garantido em banco)
    // A RPC listar_avaliacoes_professor() aplica internamente .neq("status", "invalidada") para garantir anonimato no banco
    const { data: rows, error: rpcError } = await supabase.rpc("listar_avaliacoes_professor");

    if (rpcError) {
      console.error("[api/professor/avaliacoes] Erro RPC:", rpcError);
      return NextResponse.json(
        { error: "Erro ao consultar avaliações" },
        { status: 500 }
      );
    }

    const rawList = (rows as unknown as ProfessorRpcRow[]) || [];

    // Cálculo das métricas
    const distribuicao: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    let soma = 0;
    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    let soma30 = 0;
    let count30 = 0;

    const feedbacks = rawList.map((item) => {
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
        aulaTitulo: item.aula_titulo || "Aula",
        aulaData: item.aula_data || "",
        aulaHorario: item.aula_horario || "",
        turmaId: item.turma_id || undefined,
        turmaNome: item.turma_nome || "Turma",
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
