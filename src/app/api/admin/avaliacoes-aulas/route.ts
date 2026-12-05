import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { utcToLocal } from "@/lib/dateUtils";

export const dynamic = "force-dynamic";

interface AvaliacaoQueryRow {
  id: string;
  aula_id: string;
  aluno_id: string;
  professor_id: string | null;
  turma_id: string | null;
  nota: number | null;
  comentario: string | null;
  status: string;
  observacao_interna: string | null;
  analisado_por: string | null;
  analisado_em: string | null;
  invalidado_por: string | null;
  invalidado_em: string | null;
  justificativa_invalidacao: string | null;
  created_at: string;
  updated_at: string;
  aulas: { id: string; titulo: string; inicio_em: string; status: string } | null;
  turmas: { id: string; nome: string } | null;
  alunos: { id: string; nome_completo: string; email: string } | null;
  professores: { id: string; nome_completo: string; email: string } | null;
}

function getAdminClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;

  if (!supabaseUrl || !secretKey) {
    throw new Error("SUPABASE_SECRET_KEY e NEXT_PUBLIC_SUPABASE_URL são obrigatórios no servidor.");
  }

  return createClient(supabaseUrl, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

async function validarAdmin(): Promise<{ isAdmin: boolean; userId?: string }> {
  try {
    const serverClient = createServerSupabaseClient();
    if (!serverClient) return { isAdmin: false };

    const {
      data: { user },
      error: userErr,
    } = await serverClient.auth.getUser();

    if (userErr || !user) return { isAdmin: false };

    const admin = getAdminClient();
    const { data: perfil } = await admin
      .from("perfis")
      .select("role, status")
      .eq("id", user.id)
      .single();

    return {
      isAdmin: perfil?.role === "admin" && perfil?.status === "ativo",
      userId: user.id,
    };
  } catch {
    return { isAdmin: false };
  }
}

export async function GET(req: NextRequest) {
  try {
    const authCheck = await validarAdmin();
    if (!authCheck.isAdmin) {
      return NextResponse.json({ error: "Acesso não autorizado" }, { status: 403 });
    }

    const admin = getAdminClient();
    const { searchParams } = new URL(req.url);

    const professorId = searchParams.get("professorId");
    const turmaId = searchParams.get("turmaId");
    const status = searchParams.get("status");
    const nota = searchParams.get("nota");
    const busca = searchParams.get("busca")?.toLowerCase();

    // Query completa incluindo aluno, professor, aula e turma
    let query = admin
      .from("avaliacoes_aulas")
      .select(`
        id,
        aula_id,
        aluno_id,
        professor_id,
        turma_id,
        nota,
        comentario,
        status,
        observacao_interna,
        analisado_por,
        analisado_em,
        invalidado_por,
        invalidado_em,
        justificativa_invalidacao,
        created_at,
        updated_at,
        aulas ( id, titulo, inicio_em, status ),
        turmas ( id, nome ),
        alunos ( id, nome_completo, email ),
        professores ( id, nome_completo, email )
      `)
      .order("created_at", { ascending: false });

    if (professorId && professorId !== "todos") {
      query = query.eq("professor_id", professorId);
    }
    if (turmaId && turmaId !== "todos") {
      query = query.eq("turma_id", turmaId);
    }
    if (status && status !== "todos") {
      query = query.eq("status", status);
    }
    if (nota && nota !== "todas") {
      query = query.eq("nota", parseInt(nota, 10));
    }

    const { data: rows, error: qErr } = await query;

    if (qErr) {
      console.error("[api/admin/avaliacoes-aulas] Erro query:", qErr);
      return NextResponse.json({ error: "Erro ao listar avaliações" }, { status: 500 });
    }

    let avaliacoes = ((rows as unknown as AvaliacaoQueryRow[]) || []).map((row) => {
      const localDataHora = row.aulas?.inicio_em ? utcToLocal(row.aulas.inicio_em) : null;
      return {
        id: row.id,
        aulaId: row.aula_id,
        aulaTitulo: row.aulas?.titulo || "Aula",
        aulaData: localDataHora?.date || "",
        aulaHorario: localDataHora?.time || "",
        turmaId: row.turma_id,
        turmaNome: row.turmas?.nome || "Sem Turma",
        alunoId: row.aluno_id,
        alunoNome: row.alunos?.nome_completo || "Aluno não identificado",
        alunoEmail: row.alunos?.email || "",
        professorId: row.professor_id,
        professorNome: row.professores?.nome_completo || "Docente não atribuído",
        nota: row.nota || 5,
        comentario: row.comentario || null,
        status: row.status,
        observacaoInterna: row.observacao_interna || null,
        analisadoPor: row.analisado_por || null,
        analisadoEm: row.analisado_em || null,
        invalidadoPor: row.invalidado_por || null,
        invalidadoEm: row.invalidado_em || null,
        justificativaInvalidacao: row.justificativa_invalidacao || null,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    });

    if (busca) {
      avaliacoes = avaliacoes.filter((item) =>
        item.alunoNome.toLowerCase().includes(busca) ||
        item.professorNome.toLowerCase().includes(busca) ||
        item.aulaTitulo.toLowerCase().includes(busca) ||
        (item.comentario && item.comentario.toLowerCase().includes(busca))
      );
    }

    // Calcula métricas consolidadas
    const distribuicao: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    let somaValidas = 0;
    let countValidas = 0;
    let requerAtencao = 0;
    let analisadas = 0;
    let pendentes = 0;
    let invalidadas = 0;

    for (const av of avaliacoes) {
      if (av.status === "invalidada") {
        invalidadas++;
        continue;
      }

      countValidas++;
      const n = (av.nota >= 1 && av.nota <= 5 ? av.nota : 5) as 1 | 2 | 3 | 4 | 5;
      distribuicao[n] = (distribuicao[n] || 0) + 1;
      somaValidas += n;

      if (av.status === "requer_atencao" || n <= 2) {
        requerAtencao++;
      } else if (av.status === "analisada") {
        analisadas++;
      } else {
        pendentes++;
      }
    }

    const mediaGeral = countValidas > 0 ? Number((somaValidas / countValidas).toFixed(1)) : 0;

    return NextResponse.json({
      success: true,
      metricas: {
        total: avaliacoes.length,
        totalValidas: countValidas,
        mediaGeral,
        distribuicao,
        totalRequerAtencao: requerAtencao,
        totalAnalisadas: analisadas,
        totalPendentes: pendentes,
        totalInvalidadas: invalidadas,
      },
      avaliacoes,
    });
  } catch (err: unknown) {
    console.error("[api/admin/avaliacoes-aulas] Exceção:", err);
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const authCheck = await validarAdmin();
    if (!authCheck.isAdmin) {
      return NextResponse.json({ error: "Acesso não autorizado" }, { status: 403 });
    }

    const body = await req.json();
    const { acao, avaliacaoId, observacao, justificativa } = body;

    if (!avaliacaoId) {
      return NextResponse.json({ error: "ID da avaliação é obrigatório" }, { status: 400 });
    }

    const admin = getAdminClient();

    if (acao === "analisar") {
      const { data: updated, error: updErr } = await admin
        .from("avaliacoes_aulas")
        .update({
          status: "analisada",
          observacao_interna: observacao ? observacao.trim() : null,
          analisado_por: authCheck.userId || null,
          analisado_em: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq("id", avaliacaoId)
        .select()
        .single();

      if (updErr) {
        return NextResponse.json({ error: updErr.message }, { status: 500 });
      }

      // Trilha de auditoria
      await admin.from("auditoria_logs").insert({
        ator_id: authCheck.userId || null,
        ator_role: "admin",
        acao: "UPDATE",
        entidade: "avaliacoes_aulas",
        identificador_entidade: avaliacaoId,
        metadados: { acao_admin: "analisar_avaliacao", observacao },
      });

      return NextResponse.json({ success: true, avaliacao: updated });
    }

    if (acao === "invalidar") {
      if (!justificativa || justificativa.trim().length < 3) {
        return NextResponse.json(
          { error: "A justificativa de invalidação é obrigatória e deve ter pelo menos 3 caracteres." },
          { status: 400 }
        );
      }

      const { data: updated, error: updErr } = await admin
        .from("avaliacoes_aulas")
        .update({
          status: "invalidada",
          justificativa_invalidacao: justificativa.trim(),
          invalidado_por: authCheck.userId || null,
          invalidado_em: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq("id", avaliacaoId)
        .select()
        .single();

      if (updErr) {
        return NextResponse.json({ error: updErr.message }, { status: 500 });
      }

      // Trilha de auditoria
      await admin.from("auditoria_logs").insert({
        ator_id: authCheck.userId || null,
        ator_role: "admin",
        acao: "UPDATE",
        entidade: "avaliacoes_aulas",
        identificador_entidade: avaliacaoId,
        metadados: { acao_admin: "invalidar_avaliacao", justificativa: justificativa.trim() },
      });

      return NextResponse.json({ success: true, avaliacao: updated });
    }

    return NextResponse.json({ error: "Ação inválida. Use 'analisar' ou 'invalidar'." }, { status: 400 });
  } catch (err: unknown) {
    console.error("[api/admin/avaliacoes-aulas] Erro PATCH:", err);
    return NextResponse.json({ error: "Erro interno do servidor" }, { status: 500 });
  }
}
