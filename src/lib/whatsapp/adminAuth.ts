import "server-only";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export interface AuthenticatedAdminContext {
  ok: true;
  userId: string;
  role: string;
  isMaster: boolean;
}

export interface DeniedAdminContext {
  ok: false;
  status: 401 | 403 | 500;
  error: string;
}

export async function requireActiveAdmin(): Promise<
  AuthenticatedAdminContext | DeniedAdminContext
> {
  try {
    const serverClient = createServerSupabaseClient();
    if (!serverClient) {
      return {
        ok: false,
        status: 500,
        error: "Configuração do servidor Supabase indisponível.",
      };
    }

    const {
      data: { user },
      error: authErr,
    } = await serverClient.auth.getUser();

    if (authErr || !user) {
      return { ok: false, status: 401, error: "Não autenticado." };
    }

    const adminClient = createAdminClient();
    if (!adminClient) {
      return { ok: false, status: 500, error: "Cliente administrativo indisponível." };
    }

    const { data: perfil, error: perfilErr } = await adminClient
      .from("perfis")
      .select("id, role, status, is_master")
      .eq("id", user.id)
      .maybeSingle();

    if (perfilErr || !perfil) {
      return { ok: false, status: 403, error: "Perfil de acesso não localizado." };
    }

    const isMaster = Boolean((perfil as { is_master?: boolean }).is_master);
    if (perfil.status !== "ativo" || (perfil.role !== "admin" && !isMaster)) {
      return {
        ok: false,
        status: 403,
        error: "Acesso restrito a administradores ativos.",
      };
    }

    return {
      ok: true,
      userId: perfil.id,
      role: perfil.role,
      isMaster,
    };
  } catch {
    return { ok: false, status: 401, error: "Sessão administrativa inválida." };
  }
}

export function getProviderConfigSummary() {
  const whatsapiConfigured = Boolean(process.env.WHATSAPI_API_KEY?.trim());
  const rawEncKey = process.env.WHATSAPP_TOKEN_ENCRYPTION_KEY?.trim() || "";
  const encryptionConfigured =
    /^[0-9a-fA-F]{64}$/.test(rawEncKey) || rawEncKey.length >= 16;
  const cronSecretConfigured = Boolean(process.env.CRON_SECRET?.trim());

  return {
    whatsapiConfigured,
    encryptionConfigured,
    cronSecretConfigured,
    configured: whatsapiConfigured && encryptionConfigured,
    vercelPlanCronNote:
      "Ambiente Vercel Hobby permite cron nativo apenas 1x ao dia (09:00 UTC). Para lembretes exatos de 30 minutos antes das aulas, acione /api/cron/whatsapp/process a cada 5 minutos via Supabase pg_cron+pg_net, agendador HTTPS autenticado com CRON_SECRET ou plano Vercel Pro.",
  };
}
