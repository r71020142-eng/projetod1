/**
 * Normalização e validação estrita de telefones em formato E.164.
 */

const E164_REGEX = /^\+[1-9]\d{9,14}$/;

/**
 * Converte telefone livre para E.164 (+5511999999999) quando válido.
 * Retorna null quando inválido ou incompleto.
 */
export function normalizePhoneE164(raw: string | null | undefined, defaultCountryCode = "55"): string | null {
  if (!raw || typeof raw !== "string") return null;

  let trimmed = raw.trim();
  if (!trimmed) return null;

  // Remove sufixos JID do WhatsApp quando vierem em payloads externos
  trimmed = trimmed.replace(/@(s\.whatsapp\.net|c\.us|lid|g\.us)$/i, "");

  const hasLeadingPlus = trimmed.startsWith("+");
  const digits = trimmed.replace(/\D/g, "");
  if (!digits) return null;

  let candidate: string;
  if (hasLeadingPlus) {
    candidate = `+${digits}`;
  } else if (digits.startsWith("00") && digits.length >= 12) {
    candidate = `+${digits.slice(2)}`;
  } else if (digits.length === 10 || digits.length === 11) {
    // Formato nacional brasileiro sem código de país
    candidate = `+${defaultCountryCode}${digits}`;
  } else if (digits.length >= 12 && digits.length <= 15) {
    candidate = `+${digits}`;
  } else {
    return null;
  }

  return E164_REGEX.test(candidate) ? candidate : null;
}

export function isValidE164(phone: string | null | undefined): boolean {
  return Boolean(phone && E164_REGEX.test(phone));
}

/**
 * Formato aceito no campo `number` da Uazapi (`POST /send/text`), sem `+`.
 */
export function toUazapiNumber(e164: string): string {
  const normalized = normalizePhoneE164(e164);
  if (!normalized) {
    throw new Error("Telefone inválido para envio WhatsApp.");
  }
  return normalized.slice(1);
}

/**
 * Compara dois telefones E.164 tratando variação histórica do 9º dígito brasileiro (+55 DDD 9XXXX-XXXX vs +55 DDD XXXX-XXXX).
 */
export function phonesMatch(a: string | null | undefined, b: string | null | undefined): boolean {
  const eA = normalizePhoneE164(a);
  const eB = normalizePhoneE164(b);
  if (!eA || !eB) return false;
  if (eA === eB) return true;

  // Tolerância controlada apenas para celulares brasileiros com/sem 9º dígito
  const isBr = eA.startsWith("+55") && eB.startsWith("+55");
  if (!isBr) return false;

  const stripBrNinth = (p: string): string => {
    const rest = p.slice(3); // DDD + número
    if (rest.length === 11 && rest[2] === "9") {
      return `+55${rest.slice(0, 2)}${rest.slice(3)}`;
    }
    return p;
  };

  return stripBrNinth(eA) === stripBrNinth(eB);
}

/**
 * Mascara telefone para UI/auditoria mantendo apenas últimos 4 dígitos visíveis.
 */
export function maskPhoneForDisplay(e164: string | null | undefined): string {
  const norm = normalizePhoneE164(e164);
  if (!norm) return "Telefone inválido";
  if (norm.length <= 6) return "***";
  return `${norm.slice(0, 4)}****${norm.slice(-4)}`;
}
