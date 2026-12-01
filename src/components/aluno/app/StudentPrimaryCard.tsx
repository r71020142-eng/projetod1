"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

interface StudentPrimaryCardProps {
  categoria?: string;
  titulo?: string;
  metaTexto?: string;
  progressoPercentual?: number;
  ctaTexto?: string;
  ctaHref?: string;
  totalAcoesRestantes?: number;
}

export function StudentPrimaryCard({
  categoria = "ATIVIDADE",
  titulo,
  metaTexto,
  progressoPercentual = 0,
  ctaTexto = "Continuar atividade",
  ctaHref = "/aluno/praticar",
  totalAcoesRestantes = 0,
}: StudentPrimaryCardProps) {
  const percentualSeguro = Math.min(Math.max(Math.round(progressoPercentual), 0), 100);
  const temPlano = Boolean(titulo);

  return (
    <section
      aria-label="Plano de hoje"
      className="student-today-card rounded-[20px] p-5 sm:p-7 text-white relative overflow-hidden"
    >
      <div className="relative z-10 max-w-lg space-y-4">
        {/* Cabeçalho com detalhe dourado vertical */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span
              className="w-[3px] h-6 rounded-full bg-[#D5A52E] shrink-0"
              aria-hidden="true"
            />
            <h2 className="text-[20px] sm:text-[22px] font-bold tracking-tight text-white">
              Plano de hoje
            </h2>
          </div>

          {totalAcoesRestantes > 1 && (
            <Link
              href="/aluno/praticar"
              className="text-xs font-semibold text-white/80 hover:text-white underline-offset-4 hover:underline rounded-lg px-2 py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              +{totalAcoesRestantes - 1} {totalAcoesRestantes - 1 === 1 ? "item" : "itens"}
            </Link>
          )}
        </div>

        {temPlano ? (
          <>
            <div className="space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#D5A52E]">
                {categoria}
              </p>
              <h3 className="text-[18px] sm:text-[21px] font-bold text-white leading-snug line-clamp-2">
                {titulo}
              </h3>
              {metaTexto && (
                <p className="text-sm text-white/80 font-normal">
                  {metaTexto}
                </p>
              )}
            </div>

            {/* Barra de progresso + percentual */}
            <div className="flex items-center gap-3 max-w-sm">
              <div
                className="flex-1 h-2 rounded-full bg-white/20 overflow-hidden"
                role="progressbar"
                aria-valuenow={percentualSeguro}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`Progresso do plano de hoje: ${percentualSeguro}%`}
              >
                <div
                  className="h-full rounded-full bg-[#6038E8] transition-all duration-500"
                  style={{ width: `${percentualSeguro}%` }}
                />
              </div>
              <span className="text-sm font-semibold text-white tabular-nums">
                {percentualSeguro}%
              </span>
            </div>

            {/* Ação principal única */}
            <div className="pt-1">
              <Link
                href={ctaHref}
                className="inline-flex items-center justify-center gap-2 min-h-[48px] w-full sm:w-auto sm:min-w-[260px] px-6 rounded-[16px] bg-[#6038E8] hover:bg-[#7047F5] text-white text-[15px] font-bold shadow-[0_8px_24px_rgba(96,56,232,0.35)] transition-all active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#07162F]"
              >
                <span>{ctaTexto}</span>
                <ArrowRight className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
              </Link>
            </div>
          </>
        ) : (
          <>
            <div className="space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#D5A52E]">
                EM DIA
              </p>
              <h3 className="text-[18px] sm:text-[21px] font-bold text-white leading-snug">
                Nenhuma pendência urgente hoje
              </h3>
              <p className="text-sm text-white/80">
                Aproveite para revisar flashcards ou escolher uma atividade livre.
              </p>
            </div>

            <div className="pt-1">
              <Link
                href="/aluno/praticar"
                className="inline-flex items-center justify-center gap-2 min-h-[48px] w-full sm:w-auto sm:min-w-[260px] px-6 rounded-[16px] bg-[#6038E8] hover:bg-[#7047F5] text-white text-[15px] font-bold shadow-[0_8px_24px_rgba(96,56,232,0.35)] transition-all active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#07162F]"
              >
                <span>Explorar prática</span>
                <ArrowRight className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
              </Link>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
