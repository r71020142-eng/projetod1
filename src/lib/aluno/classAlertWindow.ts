export const TEN_MINUTES_MS = 10 * 60 * 1000;

export interface ClassAlertWindowState {
  isWithinTenMinutes: boolean;
  diffMs: number;
  minutosRestantes: number;
  countdownLabel: string;
}

/**
 * Calcula se uma aula futura encontra-se dentro da janela exata de até 10 minutos antes do início.
 * Fica oculta antes dos 10 minutos (`diffMs > 600_000`) e assim que a aula começa (`diffMs <= 0`).
 */
export function computeClassAlertWindowState(
  inicioEm?: string | null,
  nowMs: number = Date.now()
): ClassAlertWindowState {
  if (!inicioEm) {
    return {
      isWithinTenMinutes: false,
      diffMs: NaN,
      minutosRestantes: 0,
      countdownLabel: "",
    };
  }

  const startMs = new Date(inicioEm).getTime();
  const diffMs = Number.isFinite(startMs) ? startMs - nowMs : NaN;
  const isWithinTenMinutes =
    Number.isFinite(diffMs) && diffMs > 0 && diffMs <= TEN_MINUTES_MS;

  if (!isWithinTenMinutes) {
    return {
      isWithinTenMinutes: false,
      diffMs,
      minutosRestantes: 0,
      countdownLabel: "",
    };
  }

  const minutosRestantes = Math.max(1, Math.ceil(diffMs / 60000));
  const countdownLabel =
    diffMs < 60000
      ? "Sua aula começa em menos de 1 minuto"
      : `Sua aula começa em ${minutosRestantes} ${minutosRestantes === 1 ? "minuto" : "minutos"}`;

  return {
    isWithinTenMinutes: true,
    diffMs,
    minutosRestantes,
    countdownLabel,
  };
}
