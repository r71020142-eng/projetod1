import { DEFAULT_TIMEZONE } from "@/lib/dateUtils";

export interface SaoPauloDateParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  isoDate: string; // YYYY-MM-DD
  hhmm: string; // HH:mm
}

export function getSaoPauloDateParts(date: Date = new Date()): SaoPauloDateParts {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: DEFAULT_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  const parts = formatter.formatToParts(date);
  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== "literal") map[p.type] = p.value;
  }

  let hourNum = Number(map.hour);
  if (hourNum === 24) hourNum = 0;
  const hourStr = String(hourNum).padStart(2, "0");

  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    hour: hourNum,
    minute: Number(map.minute),
    isoDate: `${map.year}-${map.month}-${map.day}`,
    hhmm: `${hourStr}:${map.minute}`,
  };
}

export function formatDateSaoPaulo(isoUtc: string): string {
  return new Date(isoUtc).toLocaleDateString("pt-BR", {
    timeZone: DEFAULT_TIMEZONE,
  });
}

export function formatTimeSaoPaulo(isoUtc: string): string {
  return new Date(isoUtc).toLocaleTimeString("pt-BR", {
    timeZone: DEFAULT_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month1to12: number): number {
  return new Date(Date.UTC(year, month1to12, 0)).getUTCDate();
}

/**
 * Verifica se a data de nascimento (YYYY-MM-DD) faz aniversário hoje no fuso America/Sao_Paulo.
 * Em anos não bissextos, nascidos em 29/02 são parabenizados em 28/02.
 */
export function isBirthdayTodaySaoPaulo(
  birthDateIso: string | null | undefined,
  now: Date = new Date()
): boolean {
  if (!birthDateIso) return false;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(birthDateIso.trim());
  if (!match) return false;

  const birthMonth = Number(match[2]);
  const birthDay = Number(match[3]);
  if (birthMonth < 1 || birthMonth > 12 || birthDay < 1 || birthDay > 31) return false;

  const today = getSaoPauloDateParts(now);
  if (birthMonth === 2 && birthDay === 29 && !isLeapYear(today.year)) {
    return today.month === 2 && today.day === 28;
  }

  return today.month === birthMonth && today.day === birthDay;
}

/**
 * Calcula se hoje (em America/Sao_Paulo) corresponde exatamente ao fechamento de N meses completos (>= 1)
 * desde a data de início/matrícula, tratando corretamente meses curtos (ex.: dia 31 -> dia 28/29 em fev ou 30 em abr).
 */
export function getCompletedCourseMonthsIfMilestoneToday(
  startDateIso: string | null | undefined,
  now: Date = new Date()
): number | null {
  if (!startDateIso) return null;

  // Se vier TIMESTAMPTZ completo, converte primeiro para data civil em America/Sao_Paulo
  let startYear: number;
  let startMonth: number;
  let startDay: number;

  if (/^\d{4}-\d{2}-\d{2}$/.test(startDateIso.trim())) {
    const [y, m, d] = startDateIso.trim().split("-").map(Number);
    startYear = y;
    startMonth = m;
    startDay = d;
  } else {
    const parsed = new Date(startDateIso);
    if (Number.isNaN(parsed.getTime())) return null;
    const sp = getSaoPauloDateParts(parsed);
    startYear = sp.year;
    startMonth = sp.month;
    startDay = sp.day;
  }

  const today = getSaoPauloDateParts(now);
  const diffMonths = (today.year - startYear) * 12 + (today.month - startMonth);
  if (diffMonths < 1) return null;

  const expectedDayThisMonth = Math.min(startDay, daysInMonth(today.year, today.month));
  if (today.day !== expectedDayThisMonth) {
    return null;
  }

  return diffMonths;
}

export function renderTemplate(
  template: string,
  variables: Record<string, string | number | null | undefined>
): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_full, key: string) => {
    const val = variables[key];
    return val === null || val === undefined ? "" : String(val);
  });
}
