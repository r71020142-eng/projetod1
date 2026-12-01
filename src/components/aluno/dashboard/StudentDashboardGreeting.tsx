"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { Flame } from "lucide-react";

interface StudentDashboardGreetingProps {
  nomeAluno: string;
  totalAcoesHoje: number;
  sequenciaDias?: number;
  percentualJornada?: number;
}

export function StudentDashboardGreeting({
  nomeAluno,
  totalAcoesHoje,
  sequenciaDias = 0,
  percentualJornada = 0,
}: StudentDashboardGreetingProps) {
  const { saudacao, primeiroNome, subtitulo } = useMemo(() => {
    const hora = new Date().getHours();
    let s = "Bom dia";
    if (hora >= 12 && hora < 18) {
      s = "Boa tarde";
    } else if (hora >= 18 || hora < 5) {
      s = "Boa noite";
    }

    const pNome = nomeAluno ? nomeAluno.trim().split(/\s+/)[0] : "Aluno";
    const sub =
      totalAcoesHoje > 0
        ? "Seu próximo passo está pronto."
        : "Você está em dia com seu plano de estudos.";

    return {
      saudacao: s,
      primeiroNome: pNome,
      subtitulo: sub,
    };
  }, [nomeAluno, totalAcoesHoje]);

  const percentual = Math.min(Math.max(Math.round(percentualJornada), 0), 100);
  const diasLabel =
    sequenciaDias === 1 ? "1 dia de sequência" : `${sequenciaDias} dias de sequência`;

  return (
    <section aria-label="Boas-vindas" className="space-y-3 pt-1">
      <div>
        <h1 className="text-[28px] sm:text-[32px] font-bold tracking-tight text-[#07162F] leading-tight">
          {saudacao}, <span className="text-[#6038E8]">{primeiroNome}</span>
        </h1>
        <p className="text-[15px] text-[#667085] font-normal mt-0.5">
          {subtitulo}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        {/* Pill de sequência */}
        <div className="inline-flex items-center gap-2 min-h-[42px] px-3.5 py-1.5 rounded-full bg-[#F3EFE2] border border-[#E7DFCA] text-[#07162F] text-[13px] font-semibold">
          <span className="w-6 h-6 rounded-full bg-white flex items-center justify-center shrink-0 shadow-2xs">
            <Flame className="w-3.5 h-3.5 text-[#D5A52E]" strokeWidth={1.9} aria-hidden="true" />
          </span>
          <span>{diasLabel}</span>
        </div>

        {/* Pill de progresso da Jornada */}
        <Link
          href="/aluno/jornada"
          aria-label={`Jornada: ${percentual}% concluída`}
          className="inline-flex items-center gap-2.5 min-h-[42px] px-3.5 py-1.5 rounded-full bg-white border border-[#E7E4DD] text-[13px] text-[#07162F] hover:border-[#6038E8]/40 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6038E8]"
        >
          <span className="font-medium text-[#667085]">
            Jornada <strong className="font-bold text-[#6038E8]">{percentual}%</strong>
          </span>
          <span
            aria-hidden="true"
            className="w-16 h-2 rounded-full bg-[#EEE9FF] overflow-hidden inline-block"
          >
            <span
              className="block h-full rounded-full bg-[#6038E8] transition-all duration-500"
              style={{ width: `${percentual}%` }}
            />
          </span>
        </Link>
      </div>
    </section>
  );
}
