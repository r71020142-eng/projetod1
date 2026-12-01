"use client";

import React from "react";
import { Clock, CheckCircle2, CalendarDays } from "lucide-react";
import { DiaEvolucao } from "@/types";
import { StudentSection } from "./StudentSection";

interface StudentWeeklySummaryProps {
  tempoEstudoTexto: string;
  atividadesConcluidasCount: number;
  dias: DiaEvolucao[];
}

const DEFAULT_DAYS: Array<{ label: string; minutos: number }> = [
  { label: "S", minutos: 0 },
  { label: "T", minutos: 0 },
  { label: "Q", minutos: 0 },
  { label: "Q", minutos: 0 },
  { label: "S", minutos: 0 },
  { label: "S", minutos: 0 },
  { label: "D", minutos: 0 },
];

export function StudentWeeklySummary({
  tempoEstudoTexto,
  atividadesConcluidasCount,
  dias,
}: StudentWeeklySummaryProps) {
  const serie =
    dias && dias.length > 0
      ? dias.slice(-7).map((d) => ({
          label: (d.dia || "D").slice(0, 1).toUpperCase(),
          minutos: Math.max(0, d.minutos || 0),
        }))
      : DEFAULT_DAYS;

  const diasComPratica = serie.filter((d) => d.minutos > 0).length;
  const maxMin = Math.max(...serie.map((d) => d.minutos), 30);

  // Coordenadas para sparkline SVG responsiva (viewBox 280 x 44)
  const width = 280;
  const height = 44;
  const padX = 16;
  const padY = 8;
  const usableW = width - padX * 2;
  const usableH = height - padY * 2;

  const points = serie.map((item, idx) => {
    const x =
      serie.length === 1
        ? width / 2
        : padX + (idx / (serie.length - 1)) * usableW;
    const ratio = maxMin > 0 ? item.minutos / maxMin : 0;
    const y = padY + usableH * (1 - ratio * 0.85);
    return { x, y, ...item };
  });

  const pathD = points
    .map((pt, idx) => `${idx === 0 ? "M" : "L"} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(" ");

  return (
    <StudentSection title="Resumo semanal">
      <div className="student-surface-card p-5 space-y-4">
        {/* Linha semanal limpa */}
        <div className="space-y-1.5">
          <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-full h-11 overflow-visible"
            role="img"
            aria-label={`Frequência semanal: ${diasComPratica} de 7 dias com prática registrada`}
          >
            <path
              d={pathD}
              fill="none"
              stroke="#6038E8"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity={0.75}
            />
            {points.map((pt, idx) => (
              <circle
                key={`${pt.label}-${idx}`}
                cx={pt.x}
                cy={pt.y}
                r={3.5}
                fill={pt.minutos > 0 ? "#6038E8" : "#FFFFFF"}
                stroke="#6038E8"
                strokeWidth="2"
              >
                <title>{`${pt.label}: ${pt.minutos} min`}</title>
              </circle>
            ))}
          </svg>

          <div className="grid grid-cols-7 text-center text-[11px] font-medium text-[#667085] px-1">
            {serie.map((d, idx) => (
              <span key={`${d.label}-${idx}`}>{d.label}</span>
            ))}
          </div>
        </div>

        {/* 3 Métricas reais */}
        <div className="pt-3 border-t border-[#E7E4DD] grid grid-cols-1 min-[350px]:grid-cols-3 gap-3 sm:gap-4">
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#EEE9FF] text-[#6038E8] flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-sm sm:text-[15px] font-bold text-[#07162F] leading-tight">
                {tempoEstudoTexto || "0h"}
              </p>
              <p className="text-[11px] sm:text-xs text-[#667085]">estudo</p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#EEE9FF] text-[#6038E8] flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-sm sm:text-[15px] font-bold text-[#07162F] leading-tight">
                {atividadesConcluidasCount}
              </p>
              <p className="text-[11px] sm:text-xs text-[#667085]">entregas</p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <span className="w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-[#EEE9FF] text-[#6038E8] flex items-center justify-center shrink-0">
              <CalendarDays className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-sm sm:text-[15px] font-bold text-[#07162F] leading-tight whitespace-nowrap">
                {diasComPratica}/7 dias
              </p>
            </div>
          </div>
        </div>
      </div>
    </StudentSection>
  );
}
