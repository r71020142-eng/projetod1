import "server-only";
import { FetchLike } from "./whatsapiClient";

export type UazapiConnectionState = "disconnected" | "connecting" | "connected" | "hibernated";

export interface UazapiInstanceStatusResponse {
  connected?: boolean;
  loggedIn?: boolean;
  instance?: {
    id?: string;
    status?: UazapiConnectionState | string;
    qrcode?: string;
    paircode?: string;
    name?: string;
    profileName?: string;
    owner?: string;
    isBusiness?: boolean;
    lastDisconnectReason?: string;
  };
  status?: {
    connected?: boolean;
    loggedIn?: boolean;
    jid?: { user?: string; server?: string } | null;
  };
}

export interface UazapiWebhookConfigItem {
  id?: string;
  enabled: boolean;
  url: string;
  events: string[];
  excludeMessages?: string[];
  addUrlEvents?: boolean;
  addUrlTypesMessages?: boolean;
  health?: {
    status?: string;
    failCount?: number;
    lastError?: string;
    lastSuccessAt?: string;
  };
}

export interface UazapiResult<T> {
  ok: boolean;
  statusCode: number;
  data?: T;
  error?: string;
  temporary?: boolean;
}

function normalizeServerUrl(serverUrl: string): string {
  const parsed = new URL(serverUrl.trim());
  if (parsed.protocol !== "https:") {
    throw new Error("Server URL da Uazapi deve utilizar HTTPS.");
  }
  return parsed.origin;
}

function sanitizeUazapiError(message: string, token: string): string {
  let clean = message || "Erro na API Uazapi";
  if (token && token.length > 4) {
    clean = clean.split(token).join("[REDACTED]");
  }
  return clean.slice(0, 220);
}

async function callUazapi<T>(
  serverUrl: string,
  token: string,
  path: string,
  init: RequestInit,
  fetchImpl: FetchLike = fetch
): Promise<UazapiResult<T>> {
  let base: string;
  try {
    base = normalizeServerUrl(serverUrl);
  } catch (err) {
    return {
      ok: false,
      statusCode: 400,
      error: err instanceof Error ? err.message : "Server URL inválida",
      temporary: false,
    };
  }

  try {
    const res = await fetchImpl(`${base}${path}`, {
      ...init,
      headers: {
        token,
        ...(init.body ? { "Content-Type": "application/json" } : {}),
        ...(init.headers || {}),
      },
      cache: "no-store",
    });

    const json = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!res.ok) {
      const msg =
        (typeof json?.error === "string" && json.error) ||
        (typeof json?.message === "string" && json.message) ||
        `Uazapi retornou HTTP ${res.status}`;
      const cleanMsg = sanitizeUazapiError(msg, token);
      const isPermanentRecipientError = /not on whatsapp|invalid jid|invalid number|unregistered/i.test(
        cleanMsg
      );
      return {
        ok: false,
        statusCode: res.status,
        error: cleanMsg,
        temporary: !isPermanentRecipientError && (res.status === 429 || res.status >= 500),
      };
    }

    return {
      ok: true,
      statusCode: res.status,
      data: (json as T) ?? undefined,
    };
  } catch (err) {
    return {
      ok: false,
      statusCode: 502,
      error: sanitizeUazapiError(
        err instanceof Error ? err.message : "Erro de rede Uazapi",
        token
      ),
      temporary: true,
    };
  }
}

export async function conectarInstanciaUazapi(
  params: { serverUrl: string; token: string; phone?: string },
  fetchImpl: FetchLike = fetch
): Promise<UazapiResult<UazapiInstanceStatusResponse>> {
  return callUazapi<UazapiInstanceStatusResponse>(
    params.serverUrl,
    params.token,
    "/instance/connect",
    {
      method: "POST",
      body: JSON.stringify(params.phone ? { phone: params.phone } : {}),
    },
    fetchImpl
  );
}

export async function consultarStatusUazapi(
  params: { serverUrl: string; token: string },
  fetchImpl: FetchLike = fetch
): Promise<UazapiResult<UazapiInstanceStatusResponse>> {
  return callUazapi<UazapiInstanceStatusResponse>(
    params.serverUrl,
    params.token,
    "/instance/status",
    { method: "GET" },
    fetchImpl
  );
}

export async function desconectarInstanciaUazapi(
  params: { serverUrl: string; token: string },
  fetchImpl: FetchLike = fetch
): Promise<UazapiResult<Record<string, unknown>>> {
  return callUazapi<Record<string, unknown>>(
    params.serverUrl,
    params.token,
    "/instance/disconnect",
    { method: "POST" },
    fetchImpl
  );
}

export async function enviarTextoUazapi(
  params: {
    serverUrl: string;
    token: string;
    number: string;
    text: string;
    trackId?: string;
  },
  fetchImpl: FetchLike = fetch
): Promise<UazapiResult<{ id?: string; messageid?: string; response?: { status?: string } }>> {
  return callUazapi(
    params.serverUrl,
    params.token,
    "/send/text",
    {
      method: "POST",
      body: JSON.stringify({
        number: params.number,
        text: params.text,
        linkPreview: false,
        track_source: "juno_academy",
        ...(params.trackId ? { track_id: params.trackId } : {}),
      }),
    },
    fetchImpl
  );
}

export async function configurarWebhookUazapi(
  params: {
    serverUrl: string;
    token: string;
    url: string;
    events?: string[];
    enabled?: boolean;
  },
  fetchImpl: FetchLike = fetch
): Promise<UazapiResult<UazapiWebhookConfigItem>> {
  return callUazapi<UazapiWebhookConfigItem>(
    params.serverUrl,
    params.token,
    "/webhook",
    {
      method: "POST",
      body: JSON.stringify({
        enabled: params.enabled ?? true,
        url: params.url,
        events: params.events ?? ["messages", "connection"],
        excludeMessages: ["wasSentByApi"],
        addUrlEvents: false,
        addUrlTypesMessages: false,
      }),
    },
    fetchImpl
  );
}

export async function consultarWebhookUazapi(
  params: { serverUrl: string; token: string },
  fetchImpl: FetchLike = fetch
): Promise<UazapiResult<UazapiWebhookConfigItem[]>> {
  return callUazapi<UazapiWebhookConfigItem[]>(
    params.serverUrl,
    params.token,
    "/webhook",
    { method: "GET" },
    fetchImpl
  );
}
