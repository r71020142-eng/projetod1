import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";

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
    const { aulaId, presencas, topicoTrabalhado, observacoes } = body;

    if (!aulaId || !Array.isArray(presencas)) {
      return NextResponse.json(
        { error: "aulaId e presencas (array) são obrigatórios" },
        { status: 400 }
      );
    }

    // Chama stored procedure salvar_chamada_aula
    const { error: rpcError } = await supabase.rpc("salvar_chamada_aula", {
      p_aula_id: aulaId,
      p_presencas: presencas,
      p_topico_trabalhado: topicoTrabalhado || null,
      p_observacoes: observacoes || null,
    });

    if (rpcError) {
      return NextResponse.json({ error: rpcError.message }, { status: 400 });
    }

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Erro interno ao salvar chamada";
    return NextResponse.json(
      { error: message },
      { status: 500 }
    );
  }
}
