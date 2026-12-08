import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createClient as createSupabaseJsClient } from "@supabase/supabase-js";
import { getServerEnv } from "@/lib/env";

export const dynamic = "force-dynamic";

const NO_CACHE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate",
};

/**
 * POST: Aprovação Transacional de Solicitação de Cadastro
 * Utiliza a RPC PostgreSQL public.aprovar_solicitacao_cadastro
 */
export async function POST(req: NextRequest) {
  try {
    const supabase = createServerSupabaseClient();
    if (!supabase) {
      return NextResponse.json(
        { success: false, error: "Serviço indisponível." },
        { status: 500, headers: NO_CACHE_HEADERS }
      );
    }

    const {
      data: { user },
      error: authErr,
    } = await supabase.auth.getUser();

    if (authErr || !user) {
      return NextResponse.json(
        { success: false, error: "Acesso não autenticado." },
        { status: 401, headers: NO_CACHE_HEADERS }
      );
    }

    const { data: profile } = await supabase
      .from("perfis")
      .select("id, role, status")
      .eq("id", user.id)
      .single();

    if (profile?.role !== "admin" || profile?.status !== "ativo") {
      return NextResponse.json(
        { success: false, error: "Apenas administradores ativos podem aprovar solicitações." },
        { status: 403, headers: NO_CACHE_HEADERS }
      );
    }

    const body = await req.json();
    const { solicitacaoId, tipo } = body;

    if (!solicitacaoId) {
      return NextResponse.json(
        { success: false, error: "Identificador da solicitação não informado." },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    const env = getServerEnv();
    const adminClient = createSupabaseJsClient(env.supabaseUrl, env.supabaseSecretKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const rpcName =
      tipo === "professor"
        ? "aprovar_solicitacao_professor"
        : "aprovar_solicitacao_cadastro";

    // Executa a RPC transacional com bloqueio pessimista
    const { data: rpcResult, error: rpcError } = await adminClient.rpc(
      rpcName,
      {
        p_solicitacao_id: solicitacaoId,
        p_analisado_por: user.id,
      }
    );

    if (rpcError) {
      return NextResponse.json(
        { success: false, error: rpcError.message },
        { status: 400, headers: NO_CACHE_HEADERS }
      );
    }

    return NextResponse.json(
      {
        success: true,
        mensagem:
          tipo === "professor"
            ? "Solicitação aprovada e perfil docente ativado com sucesso."
            : "Solicitação aprovada e perfil discente ativado com sucesso.",
        resultado: rpcResult,
      },
      { headers: NO_CACHE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { success: false, error: "Erro ao processar aprovação." },
      { status: 500, headers: NO_CACHE_HEADERS }
    );
  }
}
