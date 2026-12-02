import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  getProviderConfigSummary,
  requireActiveAdmin,
} from "@/lib/whatsapp/adminAuth";
import {
  decryptSecret,
  encryptSecret,
  generateHighEntropySecret,
  hashSecret,
} from "@/lib/whatsapp/crypto";
import {
  consultarWebhookUazapi,
  consultarStatusUazapi,
} from "@/lib/whatsapp/uazapiClient";
import {
  consultarInstanciaWhatsApi,
  criarInstanciaWhatsApi,
} from "@/lib/whatsapp/whatsapiClient";

export const dynamic = "force-dynamic";

function mapSafeInstance(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    provider: String(row.provider || "whatsapi_uazapi"),
    instanceName: String(row.instance_name || "JunoAcademy"),
    serverUrl: String(row.server_url || ""),
    status: String(row.status || "disconnected"),
    connectedNumber: row.connected_number ? String(row.connected_number) : null,
    profileName: row.profile_name ? String(row.profile_name) : null,
    isBusiness: typeof row.is_business === "boolean" ? row.is_business : null,
    lastDisconnectReason: row.last_disconnect_reason ? String(row.last_disconnect_reason) : null,
    lastStatusCheckAt: row.last_status_check_at ? String(row.last_status_check_at) : null,
    webhookEnabled: Boolean(row.webhook_enabled),
    webhookEvents: Array.isArray(row.webhook_events) ? row.webhook_events : [],
    webhookHealth: (row.webhook_health_json as Record<string, unknown>) || null,
    updatedAt: String(row.updated_at || new Date().toISOString()),
  };
}

/**
 * POST /api/admin/integracoes/whatsapp/instance
 * Cria a instância WhatsAPI 2.0 SOMENTE após clique e confirmação explícita do administrador.
 */
export async function POST(request: NextRequest) {
  const adminCheck = await requireActiveAdmin();
  if (!adminCheck.ok) {
    return NextResponse.json({ error: adminCheck.error }, { status: adminCheck.status });
  }

  const cfg = getProviderConfigSummary();
  if (!cfg.configured) {
    return NextResponse.json(
      {
        error: "WhatsApp não configurado. Defina as variáveis de servidor antes de criar a instância.",
        notConfigured: true,
      },
      { status: 503 }
    );
  }

  const body = (await request.json().catch(() => null)) as
    | { confirmacaoExplicita?: boolean; name?: string }
    | null;

  if (!body?.confirmacaoExplicita) {
    return NextResponse.json(
      { error: "Confirmação explícita obrigatória para criar instância." },
      { status: 400 }
    );
  }

  const supabase = createAdminClient();
  if (!supabase) {
    return NextResponse.json({ error: "Banco administrativo indisponível." }, { status: 500 });
  }

  // Impede criação duplicada silenciosa se já existir instância ativa
  const { data: existente } = await supabase
    .from("whatsapp_instancias")
    .select("id")
    .eq("ativa", true)
    .limit(1)
    .maybeSingle();

  if (existente) {
    return NextResponse.json(
      { error: "Já existe uma instância ativa cadastrada neste ambiente." },
      { status: 409 }
    );
  }

  const cleanName =
    typeof body.name === "string" && body.name.trim().length >= 3
      ? body.name.trim().slice(0, 40)
      : "JunoAcademy";

  const creation = await criarInstanciaWhatsApi({ name: cleanName });
  if (!creation.ok || !creation.data) {
    return NextResponse.json(
      { error: creation.error || "Não foi possível provisionar instância na WhatsAPI 2.0." },
      { status: creation.statusCode || 502 }
    );
  }

  const tokenEncrypted = encryptSecret(creation.data.token);
  const webhookSecret = generateHighEntropySecret(32);
  const webhookSecretHash = hashSecret(webhookSecret);
  const webhookSecretEncrypted = encryptSecret(webhookSecret);

  const normalizedStatus = ["disconnected", "connecting", "connected", "hibernated"].includes(
    creation.data.status
  )
    ? creation.data.status
    : "disconnected";

  const { data: inserted, error: insertErr } = await supabase
    .from("whatsapp_instancias")
    .insert({
      provider: "whatsapi_uazapi",
      instance_name: creation.data.name || cleanName,
      server_url: creation.data.server,
      token_encrypted: tokenEncrypted,
      webhook_secret_hash: webhookSecretHash,
      webhook_secret_encrypted: webhookSecretEncrypted,
      status: normalizedStatus,
      criado_por: adminCheck.userId,
      last_status_check_at: new Date().toISOString(),
    })
    .select(
      "id, provider, instance_name, server_url, status, connected_number, profile_name, is_business, last_disconnect_reason, last_status_check_at, webhook_enabled, webhook_events, webhook_health_json, updated_at"
    )
    .single();

  if (insertErr || !inserted) {
    return NextResponse.json(
      { error: "Falha ao registrar instância provisionada no banco." },
      { status: 500 }
    );
  }

  await supabase.from("auditoria_logs").insert({
    ator_id: adminCheck.userId,
    ator_role: adminCheck.role,
    acao: "CREATE_WHATSAPP_INSTANCE",
    entidade: "whatsapp_instancias",
    identificador_entidade: String(inserted.id),
    valores_posteriores: {
      instance_name: inserted.instance_name,
      server_url: inserted.server_url,
      status: inserted.status,
    },
  });

  // QR Code devolvido apenas de forma transiente na resposta HTTP sem persistir token nem QR
  return NextResponse.json(
    {
      success: true,
      instance: mapSafeInstance(inserted as Record<string, unknown>),
      transientQrcode: creation.data.qrcode || null,
    },
    { status: 201, headers: { "Cache-Control": "no-store" } }
  );
}

/**
 * GET /api/admin/integracoes/whatsapp/instance
 * Atualiza e consulta o status real da instância (Uazapi GET /instance/status + GET /webhook)
 * e retorna projeção segura + QR Code transiente.
 */
export async function GET() {
  const adminCheck = await requireActiveAdmin();
  if (!adminCheck.ok) {
    return NextResponse.json({ error: adminCheck.error }, { status: adminCheck.status });
  }

  const cfg = getProviderConfigSummary();
  if (!cfg.configured) {
    return NextResponse.json(
      { error: "WhatsApp não configurado.", notConfigured: true },
      { status: 503 }
    );
  }

  const supabase = createAdminClient();
  if (!supabase) {
    return NextResponse.json({ error: "Banco administrativo indisponível." }, { status: 500 });
  }

  const { data: inst } = await supabase
    .from("whatsapp_instancias")
    .select("*")
    .eq("ativa", true)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!inst) {
    return NextResponse.json({ error: "Nenhuma instância provisionada." }, { status: 404 });
  }

  let tokenPlain: string;
  try {
    tokenPlain = decryptSecret(inst.token_encrypted);
  } catch {
    return NextResponse.json(
      { error: "Não foi possível descriptografar a credencial no servidor." },
      { status: 500 }
    );
  }

  const [uazStatus, webhookList, whatsapiCheck] = await Promise.all([
    consultarStatusUazapi({ serverUrl: inst.server_url, token: tokenPlain }),
    consultarWebhookUazapi({ serverUrl: inst.server_url, token: tokenPlain }),
    consultarInstanciaWhatsApi(tokenPlain),
  ]);

  let nextStatus = inst.status;
  let connectedNumber = inst.connected_number;
  let profileName = inst.profile_name;
  let isBusiness = inst.is_business;
  let lastDisconnectReason = inst.last_disconnect_reason;
  let transientQrcode: string | null = null;
  let transientPaircode: string | null = null;

  if (uazStatus.ok && uazStatus.data) {
    const rawState = uazStatus.data.instance?.status;
    if (rawState && ["disconnected", "connecting", "connected", "hibernated"].includes(rawState)) {
      nextStatus = rawState;
    } else if (uazStatus.data.status?.connected && uazStatus.data.status?.loggedIn) {
      nextStatus = "connected";
    }

    if (uazStatus.data.status?.jid?.user) {
      connectedNumber = `+${uazStatus.data.status.jid.user}`;
    } else if (uazStatus.data.instance?.owner && /^\d{10,15}/.test(uazStatus.data.instance.owner)) {
      connectedNumber = `+${uazStatus.data.instance.owner.replace(/\D/g, "")}`;
    }

    profileName = uazStatus.data.instance?.profileName || profileName;
    if (typeof uazStatus.data.instance?.isBusiness === "boolean") {
      isBusiness = uazStatus.data.instance.isBusiness;
    }
    lastDisconnectReason = uazStatus.data.instance?.lastDisconnectReason || null;
    transientQrcode = uazStatus.data.instance?.qrcode || null;
    transientPaircode = uazStatus.data.instance?.paircode || null;
  } else if (whatsapiCheck.ok && whatsapiCheck.data) {
    if (["disconnected", "connecting", "connected", "hibernated"].includes(whatsapiCheck.data.status)) {
      nextStatus = whatsapiCheck.data.status;
    }
    transientQrcode = whatsapiCheck.data.qrcode || null;
  }

  const firstWebhook = Array.isArray(webhookList.data) ? webhookList.data[0] : undefined;

  const { data: updated } = await supabase
    .from("whatsapp_instancias")
    .update({
      status: nextStatus,
      connected_number: connectedNumber,
      profile_name: profileName,
      is_business: isBusiness,
      last_disconnect_reason: lastDisconnectReason,
      last_status_check_at: new Date().toISOString(),
      ...(firstWebhook
        ? {
            webhook_enabled: Boolean(firstWebhook.enabled),
            webhook_events: firstWebhook.events || ["messages", "connection"],
            webhook_health_json: firstWebhook.health || null,
          }
        : {}),
    })
    .eq("id", inst.id)
    .select(
      "id, provider, instance_name, server_url, status, connected_number, profile_name, is_business, last_disconnect_reason, last_status_check_at, webhook_enabled, webhook_events, webhook_health_json, updated_at"
    )
    .single();

  return NextResponse.json(
    {
      instance: updated ? mapSafeInstance(updated as Record<string, unknown>) : null,
      transientQrcode: nextStatus === "connected" ? null : transientQrcode,
      transientPaircode: nextStatus === "connected" ? null : transientPaircode,
      providerCheckOk: uazStatus.ok || whatsapiCheck.ok,
      providerError: !uazStatus.ok ? uazStatus.error : undefined,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
