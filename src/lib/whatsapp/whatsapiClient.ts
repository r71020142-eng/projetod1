import "server-only";

export const WHATSAPI_BASE_URL = "https://whatsapi.my/api/public/v1";

export interface WhatsApiInstancePayload {
  server: string;
  token: string;
  name: string;
  status: string;
  qrcode?: string | null;
}

export interface WhatsApiResult<T> {
  ok: boolean;
  statusCode: number;
  data?: T;
  error?: string;
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

function getWhatsApiKey(): string | null {
  const key = process.env.WHATSAPI_API_KEY?.trim();
  return key && key.length > 0 ? key : null;
}

export function isWhatsApiConfigured(): boolean {
  return Boolean(getWhatsApiKey());
}

/**
 * Remove eventuais tokens ou headers sensíveis antes de expor qualquer erro administrativo.
 */
function sanitizeProviderError(message: string, secrets: Array<string | undefined | null>): string {
  let clean = message || "Falha na comunicação com a WhatsAPI.";
  for (const s of secrets) {
    if (s && s.length > 4) {
      clean = clean.split(s).join("[REDACTED]");
    }
  }
  return clean.slice(0, 220);
}

/**
 * Cria instância exclusivamente na WhatsAPI 2.0 (POST /instance).
 */
export async function criarInstanciaWhatsApi(
  options?: { name?: string },
  fetchImpl: FetchLike = fetch
): Promise<WhatsApiResult<WhatsApiInstancePayload>> {
  const apiKey = getWhatsApiKey();
  if (!apiKey) {
    return {
      ok: false,
      statusCode: 503,
      error: "WHATSAPI_NOT_CONFIGURED",
    };
  }

  try {
    const res = await fetchImpl(`${WHATSAPI_BASE_URL}/instance`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: options?.name ? JSON.stringify({ name: options.name }) : undefined,
      cache: "no-store",
    });

    const json = (await res.json().catch(() => null)) as
      | { success?: boolean; data?: WhatsApiInstancePayload; error?: string; message?: string }
      | null;

    if (!res.ok || !json?.success || !json?.data?.token || !json?.data?.server) {
      return {
        ok: false,
        statusCode: res.status || 502,
        error: sanitizeProviderError(
          json?.error || json?.message || `WhatsAPI retornou HTTP ${res.status}`,
          [apiKey, json?.data?.token]
        ),
      };
    }

    return {
      ok: true,
      statusCode: res.status,
      data: json.data,
    };
  } catch (err) {
    return {
      ok: false,
      statusCode: 502,
      error: sanitizeProviderError(
        err instanceof Error ? err.message : "Erro de rede na WhatsAPI",
        [apiKey]
      ),
    };
  }
}

/**
 * Consulta instância existente na WhatsAPI 2.0 (GET /instance?token=...).
 */
export async function consultarInstanciaWhatsApi(
  instanceToken: string,
  fetchImpl: FetchLike = fetch
): Promise<WhatsApiResult<WhatsApiInstancePayload>> {
  const apiKey = getWhatsApiKey();
  if (!apiKey) {
    return {
      ok: false,
      statusCode: 503,
      error: "WHATSAPI_NOT_CONFIGURED",
    };
  }

  try {
    const res = await fetchImpl(
      `${WHATSAPI_BASE_URL}/instance?token=${encodeURIComponent(instanceToken)}`,
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${apiKey}`,
        },
        cache: "no-store",
      }
    );

    const json = (await res.json().catch(() => null)) as
      | { success?: boolean; data?: WhatsApiInstancePayload; error?: string; message?: string }
      | null;

    if (!res.ok || !json?.success || !json?.data) {
      return {
        ok: false,
        statusCode: res.status || 502,
        error: sanitizeProviderError(
          json?.error || json?.message || `WhatsAPI retornou HTTP ${res.status}`,
          [apiKey, instanceToken]
        ),
      };
    }

    return {
      ok: true,
      statusCode: res.status,
      data: json.data,
    };
  } catch (err) {
    return {
      ok: false,
      statusCode: 502,
      error: sanitizeProviderError(
        err instanceof Error ? err.message : "Erro de rede na WhatsAPI",
        [apiKey, instanceToken]
      ),
    };
  }
}
