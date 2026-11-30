import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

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
      .maybeSingle();

    if (perfil?.role === "admin" && perfil?.status === "ativo") {
      return { isAdmin: true, userId: user.id };
    }

    return { isAdmin: false };
  } catch {
    return { isAdmin: false };
  }
}

export async function GET() {
  try {
    const { isAdmin } = await validarAdmin();
    if (!isAdmin) {
      return NextResponse.json({ error: "Acesso não autorizado." }, { status: 403 });
    }

    const admin = getAdminClient();

    // 1. Contagem de atividades
    const { count: totalAtividades } = await admin
      .from("exercicios_interativos")
      .select("*", { count: "exact", head: true });

    const { count: totalPublicadas } = await admin
      .from("exercicios_interativos")
      .select("*", { count: "exact", head: true })
      .eq("status", "publicado");

    // 2. Contagem de tentativas
    const { data: tentativas } = await admin
      .from("tentativas_exercicios")
      .select("id, status, percentual_aproveitamento, pontos_obtidos, pontos_totais");

    const totalTentativas = tentativas?.length || 0;
    const concluidas = tentativas?.filter((t) => t.status === "concluida") || [];
    const mediaAcertos =
      concluidas.length > 0
        ? Math.round(
            concluidas.reduce((acc, t) => acc + (t.percentual_aproveitamento || 0), 0) / concluidas.length
          )
        : 0;

    return NextResponse.json({
      success: true,
      indicadores: {
        totalAtividades: totalAtividades || 0,
        totalPublicadas: totalPublicadas || 0,
        totalTentativas,
        totalConcluidas: concluidas.length,
        mediaAcertos,
      },
    });
  } catch (err: unknown) {
    return NextResponse.json({ error: (err as Error)?.message || "Erro interno" }, { status: 500 });
  }
}
