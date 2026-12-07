"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarDays, ArrowRight, Video, Clock } from "lucide-react";
import { ProximaAula } from "@/types";
import { DEFAULT_TIMEZONE, utcToLocal } from "@/lib/dateUtils";
import { computeClassAlertWindowState } from "@/lib/aluno/classAlertWindow";

interface CompactNextClassCardProps {
  aula?: ProximaAula | null;
}

export function CompactNextClassCard({ aula }: CompactNextClassCardProps) {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    setNowMs(Date.now());
    if (!aula?.inicioEm) return;

    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);

    return () => window.clearInterval(timer);
  }, [aula?.inicioEm]);

  if (!aula) {
    return (
      <section
        aria-label="Próxima aula"
        className="relative rounded-[18px] bg-[#07162F] text-white overflow-hidden shadow-[0_8px_30px_rgba(7,22,47,0.08)]"
      >
        <span
          aria-hidden="true"
          className="absolute left-0 top-0 bottom-0 w-1.5 bg-[#D5A52E]"
        />
        <div className="pl-4 sm:pl-5 pr-3.5 sm:pr-4 py-3.5 min-h-[72px] flex items-center justify-between gap-2.5 sm:gap-3">
          <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
            <div className="pr-2.5 sm:pr-3.5 border-r border-white/15 shrink-0 flex items-center justify-center">
              <CalendarDays
                className="w-5 h-5 sm:w-6 sm:h-6 text-[#D5A52E]"
                strokeWidth={1.75}
                aria-hidden="true"
              />
            </div>
            <div className="min-w-0">
              <h2 className="text-[14px] sm:text-[15px] font-bold text-white leading-tight">
                Próxima aula
              </h2>
              <p className="text-xs sm:text-[13px] text-white/80 leading-snug line-clamp-2 mt-0.5">
                Nenhuma aula agendada
              </p>
            </div>
          </div>

          <Link
            href="/aluno/aulas"
            className="inline-flex items-center gap-1 min-h-[48px] px-1.5 sm:px-2 text-xs sm:text-[13px] font-bold text-[#D5A52E] hover:text-[#E5B842] shrink-0 whitespace-nowrap rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D5A52E]"
          >
            <span>Ver agenda</span>
            <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" strokeWidth={2} aria-hidden="true" />
          </Link>
        </div>
      </section>
    );
  }

  const trimmedZoom = aula.meetingUrl ? aula.meetingUrl.trim() : "";
  const temZoom = /^https?:\/\//i.test(trimmedZoom);

  const { isWithinTenMinutes, countdownLabel } = computeClassAlertWindowState(
    aula.inicioEm,
    nowMs
  );
  const localHorario = aula.inicioEm
    ? utcToLocal(aula.inicioEm, DEFAULT_TIMEZONE).time
    : aula.horario;

  return (
    <div className="space-y-3">
      {isWithinTenMinutes && (
        <section
          role="status"
          aria-live="polite"
          aria-label="Aviso de aula prestes a começar"
          className="rounded-[18px] bg-gradient-to-r from-[#D5A52E] via-[#E0B13D] to-[#D5A52E] text-[#07162F] p-4 shadow-[0_10px_28px_rgba(213,165,46,0.28)] border border-[#B88B1E]/30 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3"
        >
          <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
            <div className="w-10 h-10 rounded-xl bg-[#07162F] text-[#D5A52E] flex items-center justify-center shrink-0">
              <Clock className="w-5 h-5" strokeWidth={2} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#07162F]/80">
                {countdownLabel}
              </p>
              <p className="text-sm sm:text-[15px] font-extrabold text-[#07162F] truncate">
                {aula.titulo} • às {localHorario}
              </p>
            </div>
          </div>

          {temZoom && (
            <a
              href={trimmedZoom}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-[#07162F] hover:bg-[#0B2146] text-white text-xs sm:text-[13px] font-bold shrink-0 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#07162F]"
            >
              <Video className="w-4 h-4 text-[#D5A52E]" aria-hidden="true" />
              <span>Entrar na aula</span>
              <ArrowRight className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
            </a>
          )}
        </section>
      )}

      <section
        aria-label="Próxima aula"
        className="relative rounded-[18px] bg-[#07162F] text-white overflow-hidden shadow-[0_8px_30px_rgba(7,22,47,0.08)]"
      >
        <span
          aria-hidden="true"
          className="absolute left-0 top-0 bottom-0 w-1.5 bg-[#D5A52E]"
        />
        <div className="pl-5 pr-4 py-3.5 min-h-[76px] flex flex-wrap sm:flex-nowrap items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0 flex-1">
            <div className="pr-3.5 border-r border-white/15 shrink-0 flex items-center justify-center">
              {temZoom ? (
                <Video
                  className="w-6 h-6 text-[#D5A52E]"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              ) : (
                <CalendarDays
                  className="w-6 h-6 text-[#D5A52E]"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h2 className="text-[15px] font-bold text-white leading-tight truncate">
                  {aula.titulo || "Próxima aula"}
                </h2>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                    aula.status === "confirmada"
                      ? "bg-[#16A36A]/20 text-emerald-300"
                      : "bg-white/15 text-white/85"
                  }`}
                >
                  {aula.status === "confirmada" ? "Confirmada" : "A confirmar"}
                </span>
              </div>
              <p className="text-[13px] text-white/75 truncate mt-0.5">
                {aula.dataTexto} • Prof. {aula.professorNome}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 ml-auto">
            {temZoom ? (
              <a
                href={trimmedZoom}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 min-h-[48px] px-4 rounded-xl bg-[#D5A52E] hover:bg-[#E2B43F] text-[#07162F] text-[13px] font-bold shrink-0 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <span>Entrar no Zoom</span>
                <ArrowRight className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
              </a>
            ) : (
              <Link
                href="/aluno/aulas"
                className="inline-flex items-center gap-1 min-h-[48px] px-2 text-[13px] font-bold text-[#D5A52E] hover:text-[#E5B842] shrink-0 whitespace-nowrap rounded-xl transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D5A52E]"
              >
                <span>Ver agenda</span>
                <ArrowRight className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
              </Link>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
