import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { validateBirthDate } from "@/lib/student/studentProfileUtils";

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

    const { data: profRow, error: profError } = await supabase
      .from("professores")
      .select("id, perfil_id, nome_completo, email, telefone, data_nascimento, biografia_pedagogica, idiomas_falados, status, avatar_url")
      .eq("perfil_id", user.id)
      .single();

    if (profError || !profRow) {
      return NextResponse.json(
        { error: "Registro de docente não encontrado" },
        { status: 404 }
      );
    }

    return NextResponse.json({ professor: profRow });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Erro interno ao buscar perfil";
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

    const body = await request.json();
    const {
      telefone,
      data_nascimento,
      biografia_pedagogica,
      idiomas_falados,
      avatar_url,
      nome_completo,
    } = body;

    const updatePayload: Record<string, string | string[] | null> = {
      updated_at: new Date().toISOString(),
    };

    if (telefone !== undefined) updatePayload.telefone = telefone;
    if (data_nascimento !== undefined) {
      const dobCheck = validateBirthDate(data_nascimento, { required: false });
      if (!dobCheck.valid) {
        return NextResponse.json(
          { error: dobCheck.error || "Data de nascimento inválida." },
          { status: 400 }
        );
      }
      updatePayload.data_nascimento = dobCheck.normalized;
    }
    if (biografia_pedagogica !== undefined) updatePayload.biografia_pedagogica = biografia_pedagogica;
    if (idiomas_falados !== undefined) updatePayload.idiomas_falados = idiomas_falados;
    if (avatar_url !== undefined) updatePayload.avatar_url = avatar_url;
    if (nome_completo !== undefined) updatePayload.nome_completo = nome_completo;

    // Atualiza tabela professores
    const { error: profUpdateError } = await supabase
      .from("professores")
      .update(updatePayload)
      .eq("perfil_id", user.id);

    if (profUpdateError) {
      return NextResponse.json(
        { error: profUpdateError.message },
        { status: 400 }
      );
    }

    // Se nome_completo ou avatar_url mudou, sincroniza em public.perfis
    if (nome_completo !== undefined || avatar_url !== undefined) {
      const perfilPayload: Record<string, string | null> = {};
      if (nome_completo !== undefined) perfilPayload.nome_completo = nome_completo;
      if (avatar_url !== undefined) perfilPayload.avatar_url = avatar_url;

      await supabase.from("perfis").update(perfilPayload).eq("id", user.id);
    }

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Erro interno ao atualizar perfil";
    return NextResponse.json(
      { error: message },
      { status: 500 }
    );
  }
}
