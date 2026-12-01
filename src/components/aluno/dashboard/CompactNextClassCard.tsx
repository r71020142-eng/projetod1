"use client";

import React from "react";
import Link from "next/link";
import { CalendarDays, ArrowRight, Video } from "lucide-react";
import { ProximaAula } from "@/types";

interface CompactNextClassCardProps {
  aula?: ProximaAula | null;
}

export function CompactNextClassCard({ aula }: CompactNextClassCardProps) {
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

  const temZoom = Boolean(aula.meetingUrl && aula.meetingUrl.trim().length > 0);

  return (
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
              href={aula.meetingUrl}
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
  );
}
