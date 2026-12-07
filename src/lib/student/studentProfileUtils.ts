import { SUPPORTED_LANGUAGES } from "@/lib/i18n/translations";
import { DEFAULT_TIMEZONE, utcToLocal } from "@/lib/dateUtils";

/**
 * Lista canônica dos idiomas suportados pelo sistema para aprendizado do aluno,
 * derivada de SUPPORTED_LANGUAGES.
 */
export const IDIOMAS_DESEJADOS_SUPORTADOS = SUPPORTED_LANGUAGES.map((l) => l.label);

const ISO_DATE_REGEX = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Retorna a data de hoje (YYYY-MM-DD) no fuso oficial da plataforma.
 */
export function getTodayIsoLocal(timeZone: string = DEFAULT_TIMEZONE): string {
  return utcToLocal(new Date().toISOString(), timeZone).date;
}

/**
 * Valida formato YYYY-MM-DD, existência no calendário e bloqueia datas futuras.
 * Não impõe idade mínima arbitrária.
 */
export function validateBirthDate(
  rawValue: string | null | undefined,
  options: { required?: boolean } = {}
): { valid: boolean; normalized: string | null; error?: string } {
  const trimmed = typeof rawValue === "string" ? rawValue.trim() : "";

  if (!trimmed) {
    if (options.required) {
      return { valid: false, normalized: null, error: "Informe a data de nascimento." };
    }
    return { valid: true, normalized: null };
  }

  const match = ISO_DATE_REGEX.exec(trimmed);
  if (!match) {
    return {
      valid: false,
      normalized: null,
      error: "Informe uma data de nascimento válida (AAAA-MM-DD).",
    };
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (year < 1900 || month < 1 || month > 12 || day < 1 || day > 31) {
    return {
      valid: false,
      normalized: null,
      error: "Informe uma data de nascimento válida.",
    };
  }

  const checkDate = new Date(Date.UTC(year, month - 1, day));
  if (
    checkDate.getUTCFullYear() !== year ||
    checkDate.getUTCMonth() !== month - 1 ||
    checkDate.getUTCDate() !== day
  ) {
    return {
      valid: false,
      normalized: null,
      error: "A data de nascimento informada não existe no calendário.",
    };
  }

  const todayStr = getTodayIsoLocal();
  if (trimmed > todayStr) {
    return {
      valid: false,
      normalized: null,
      error: "A data de nascimento não pode ser futura.",
    };
  }

  return { valid: true, normalized: trimmed };
}

/**
 * Calcula a idade em anos completos a partir de YYYY-MM-DD.
 */
export function calculateAgeFromBirthDate(
  birthDateStr: string | null | undefined,
  fallbackIdade?: number | null
): number | null {
  const check = validateBirthDate(birthDateStr, { required: false });
  if (!check.valid || !check.normalized) {
    return typeof fallbackIdade === "number" && Number.isFinite(fallbackIdade) && fallbackIdade > 0
      ? fallbackIdade
      : null;
  }

  const [bYear, bMonth, bDay] = check.normalized.split("-").map(Number);
  const [tYear, tMonth, tDay] = getTodayIsoLocal().split("-").map(Number);

  let age = tYear - bYear;
  if (tMonth < bMonth || (tMonth === bMonth && tDay < bDay)) {
    age--;
  }
  return age >= 0 ? age : null;
}

/**
 * Mescla de forma idempotente conteúdos antigos de `sobre_aluno` e `biografia`
 * sem perder nem duplicar texto.
 */
export function mergeSobreAlunoIntoBiografia(
  sobreAluno?: string | null,
  biografia?: string | null
): string {
  const sobre = typeof sobreAluno === "string" ? sobreAluno.trim() : "";
  const bio = typeof biografia === "string" ? biografia.trim() : "";

  if (!bio && !sobre) return "";
  if (!bio) return sobre;
  if (!sobre) return bio;
  if (bio.toLowerCase().includes(sobre.toLowerCase())) return bio;
  return `${bio}\n\n${sobre}`;
}

/**
 * Valida o idioma desejado opcional contra os idiomas realmente suportados pelo sistema.
 */
export function normalizeIdiomaDesejado(value?: string | null): {
  valid: boolean;
  normalized: string | null;
  error?: string;
} {
  const trimmed = typeof value === "string" ? value.trim() : "";
  if (!trimmed) {
    return { valid: true, normalized: null };
  }
  const match = IDIOMAS_DESEJADOS_SUPORTADOS.find(
    (lang) => lang.toLowerCase() === trimmed.toLowerCase()
  );
  if (!match) {
    return {
      valid: false,
      normalized: null,
      error: "Selecione um idioma suportado pelo sistema.",
    };
  }
  return { valid: true, normalized: match };
}
