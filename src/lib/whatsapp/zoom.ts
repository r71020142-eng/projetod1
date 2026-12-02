/**
 * Parsers e validadores determinísticos para comandos recebidos no WhatsApp
 * (LINK <CODIGO_DA_AULA> https://... e opt-out PARAR).
 */

export type ParsedZoomCommand =
  | { ok: true; codigoAula: string; url: string }
  | { ok: false; reason: "not_a_link_command" | "missing_code_or_url" | "invalid_zoom_url" };

/**
 * Valida estritamente se a URL pertence a host oficial Zoom em HTTPS.
 */
export function validateZoomUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 512) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return null;
    if (parsed.username || parsed.password) return null;

    const host = parsed.hostname.toLowerCase();
    const isOfficialZoomHost = host === "zoom.us" || host.endsWith(".zoom.us");
    if (!isOfficialZoomHost) return null;

    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Interpreta mensagens no formato:
 * `LINK <CODIGO_DA_AULA> https://us02web.zoom.us/j/...`
 */
export function parseZoomReplyCommand(rawText: string | null | undefined): ParsedZoomCommand {
  if (!rawText || typeof rawText !== "string") {
    return { ok: false, reason: "not_a_link_command" };
  }

  const trimmed = rawText.trim();
  if (!/^LINK\b/i.test(trimmed)) {
    return { ok: false, reason: "not_a_link_command" };
  }

  const tokens = trimmed.split(/\s+/);
  if (tokens.length < 3) {
    return { ok: false, reason: "missing_code_or_url" };
  }

  const codigo = tokens[1].toUpperCase().replace(/[^A-Z0-9]/g, "");
  const rawUrl = tokens[2];

  if (!codigo || codigo.length < 4 || codigo.length > 16) {
    return { ok: false, reason: "missing_code_or_url" };
  }

  const validatedUrl = validateZoomUrl(rawUrl);
  if (!validatedUrl) {
    return { ok: false, reason: "invalid_zoom_url" };
  }

  return {
    ok: true,
    codigoAula: codigo,
    url: validatedUrl,
  };
}

const EXACT_OPT_OUT_TOKENS = new Set([
  "PARAR",
  "STOP",
  "SAIR",
  "DESCADASTRAR",
  "CANCELAR RECEBIMENTO",
  "PARAR DE RECEBER",
]);

/**
 * Reconhece exclusivamente pedidos inequívocos de descadastro (opt-out),
 * sem alterar consentimento diante de frases ambíguas.
 */
export function isExplicitOptOutCommand(rawText: string | null | undefined): boolean {
  if (!rawText || typeof rawText !== "string") return false;
  const normalized = rawText
    .trim()
    .replace(/[.!?]+$/g, "")
    .replace(/\s+/g, " ")
    .toUpperCase();

  return EXACT_OPT_OUT_TOKENS.has(normalized);
}
