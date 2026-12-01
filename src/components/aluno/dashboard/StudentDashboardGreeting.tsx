"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import { Calendar, Flame, TrendingUp } from "lucide-react";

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
  percentualJornada,
}: StudentDashboardGreetingProps) {
  const { saudacao, dataFormatada, primeiroNome, subtitulo } = useMemo(() => {
    const agora = new Date();
    const hora = agora.getHours();

    let s = "Bom dia";
    if (hora >= 12 && hora < 18) {
      s = "Boa tarde";
    } else if (hora >= 18 || hora < 5) {
      s = "Boa noite";
    }

    const dataFmt = agora.toLocaleDateString("pt-BR", {
      weekday: "short",
      day: "numeric",
      month: "short",
    });

    const pNome = nomeAluno ? nomeAluno.split(" ")[0] : "Aluno";

    let sub = "";
    if (totalAcoesHoje === 0) {
      sub = "Tudo concluído por hoje! Você está em dia com seu plano de estudos.";
    } else if (totalAcoesHoje === 1) {
      sub = "Você tem 1 ação para avançar hoje.";
    } else {
      sub = `Você tem ${totalAcoesHoje} ações para avançar hoje.`;
    }

    return {
      saudacao: s,
      dataFormatada: dataFmt,
      primeiroNome: pNome,
      subtitulo: sub,
    };
  }, [nomeAluno, totalAcoesHoje]);

  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-1">
      <div>
        <h1 className="text-xl sm:text-[28px] font-serif font-bold tracking-tight text-[#07132E] leading-tight">
          {saudacao}, <span className="text-[#5B2FE8]">{primeiroNome}</span>
        </h1>
        <p className="text-xs sm:text-sm text-[#60708F] font-sans font-normal mt-0.5">
          {subtitulo}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 font-sans">
        {sequenciaDias > 0 && (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200/80 text-amber-800 text-[11px] font-bold">
            <Flame className="w-3.5 h-3.5 text-amber-500" aria-hidden="true" />
            <span>{sequenciaDias}d seguidos</span>
          </span>
        )}

        {percentualJornada !== undefined && (
          <Link
            href="/aluno/jornada"
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#5B2FE8]/10 border border-[#5B2FE8]/20 text-[#5B2FE8] text-[11px] font-bold hover:bg-[#5B2FE8]/15 transition-colors active:scale-95"
          >
            <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{Math.round(percentualJornada)}% da trilha</span>
          </Link>
        )}

        <div className="hidden sm:flex items-center gap-1.5 text-[11px] font-medium text-[#60708F] pl-1">
          <Calendar className="w-3.5 h-3.5 text-[#60708F]/80" aria-hidden="true" />
          <span className="capitalize">{dataFormatada}</span>
        </div>
      </div>
    </div>
  );
}
