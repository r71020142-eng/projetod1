import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createClient as createSupabaseJsClient } from "@supabase/supabase-js";
import { getServerEnv } from "@/lib/env";

export const dynamic = "force-dynamic";

const NO_CACHE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
};

/**
 * Validação de Administrador Ativo no Servidor
 */
async function validarAdminAtivo() {
  const supabase = createServerSupabaseClient();
  if (!supabase) return null;

  const {
    data: { user },
    error: authErr,
  } = await supabase.auth.getUser();

  if (authErr || !user) return null;

  const { data: profile } = await supabase
    .from("perfis")
    .select("id, role, status")
    .eq("id", user.id)
    .single();

  if (profile?.role === "admin" && profile?.status === "ativo") {
    return { user, profile };
  }

  return null;
}

/**
 * GET: Listar solicitações de cadastro com filtros (pendente, aprovado, rejeitado, todos)
 */
export async function GET(req: NextRequest) {
  try {
    const adminAuth = await validarAdminAtivo();
    if (!adminAuth) {
      return NextResponse.json(
        { success: false, error: "Acesso negado: apenas administradores ativos." },
        { status: 403, headers: NO_CACHE_HEADERS }
      );
    }

    const { searchParams } = new URL(req.url);
    const statusFiltro = searchParams.get("status") || "pendentes";
    const tipo = searchParams.get("tipo") === "professor" ? "professor" : "aluno";
    const tabela =
      tipo === "professor"
        ? "solicitacoes_cadastro_professores"
        : "solicitacoes_cadastro_alunos";

    const env = getServerEnv();
    const adminClient = createSupabaseJsClient(env.supabaseUrl, env.supabaseSecretKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    let query = adminClient
      .from(tabela)
      .select("*, analisador:analisado_por(nome_completo, email)")
      .order("created_at", { ascending: false });

    if (statusFiltro === "pendentes" || statusFiltro === "pendente") {
      query = query.eq("status", "pendente");
    } else if (statusFiltro === "aprovados" || statusFiltro === "aprovado") {
      query = query.eq("status", "aprovado");
    } else if (statusFiltro === "rejeitados" || statusFiltro === "rejeitado") {
      query = query.eq("status", "rejeitado");
    }

    const { data: solicitacoes, error } = await query;

    if (error) {
      return NextResponse.json(
        { success: false, error: error.message },
        { status: 500, headers: NO_CACHE_HEADERS }
      );
    }

    // Contadores para os filtros do tipo ativo
    const { count: totalPendentes } = await adminClient
      .from(tabela)
      .select("*", { count: "exact", head: true })
      .eq("status", "pendente");

    const { count: totalAprovados } = await adminClient
      .from(tabela)
      .select("*", { count: "exact", head: true })
      .eq("status", "aprovado");

    const { count: totalRejeitados } = await adminClient
      .from(tabela)
      .select("*", { count: "exact", head: true })
      .eq("status", "rejeitado");

    const { count: totalGeral } = await adminClient
      .from(tabela)
      .select("*", { count: "exact", head: true });

    const { count: pendentesAlunos } = await adminClient
      .from("solicitacoes_cadastro_alunos")
      .select("*", { count: "exact", head: true })
      .eq("status", "pendente");

    const { count: pendentesProfessores } = await adminClient
      .from("solicitacoes_cadastro_professores")
      .select("*", { count: "exact", head: true })
      .eq("status", "pendente");

    return NextResponse.json(
      {
        success: true,
        tipo,
        solicitacoes: solicitacoes || [],
        contadores: {
          pendentes: totalPendentes || 0,
          aprovados: totalAprovados || 0,
          rejeitados: totalRejeitados || 0,
          todos: totalGeral || 0,
        },
        pendentesPorTipo: {
          alunos: pendentesAlunos || 0,
          professores: pendentesProfessores || 0,
        },
      },
      { headers: NO_CACHE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { success: false, error: "Erro interno ao carregar solicitações." },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}
