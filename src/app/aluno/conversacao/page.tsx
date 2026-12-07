"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  MessagesSquare,
  CheckCircle2,
  ArrowRight,
  Utensils,
  Plane,
  ShieldCheck,
  Coffee,
  Hotel,
  LogOut,
  BookOpen,
} from "lucide-react";
import { CONVERSACAO_CENARIOS, ConversacaoCenario } from "@/data/conversacaoCenarios";
import {
  conversacaoProgressRepository,
  ConversacaoCenarioProgresso,
} from "@/data/conversacaoProgressRepository";
import { useAlunoIdentity } from "@/app/aluno/AlunoLayoutClient";

function getScenarioIcon(cenario: ConversacaoCenario) {
  switch (cenario.id) {
    case "restaurante":
      return Utensils;
    case "check-in-aeroporto":
      return Plane;
    case "detector-metais-raio-x":
      return ShieldCheck;
    case "comidas-bebidas-aviao":
      return Coffee;
    case "check-in-hotel":
      return Hotel;
    case "check-out-hotel":
      return LogOut;
    default:
      return MessagesSquare;
  }
}

export default function AlunoConversacaoPage() {
  const identity = useAlunoIdentity();
  const alunoId = identity?.isRealAuth
    ? identity.alunoId || identity.id
    : identity?.alunoId || "alu-001";

  const [progressoMap, setProgressoMap] = useState<
    Record<string, ConversacaoCenarioProgresso>
  >({});

  const carregarProgresso = useCallback(async () => {
    if (!alunoId) return;
    const mapa = await conversacaoProgressRepository.listarProgressoAluno(alunoId);
    setProgressoMap(mapa);
  }, [alunoId]);

  useEffect(() => {
    carregarProgresso();
    const onUpdated = () => carregarProgresso();
    window.addEventListener("mtd_storage_updated", onUpdated);
    return () => window.removeEventListener("mtd_storage_updated", onUpdated);
  }, [carregarProgresso]);

  const totalConcluidos = CONVERSACAO_CENARIOS.filter((c) => Boolean(progressoMap[c.id])).length;

  return (
    <div className="space-y-6 pt-1 pb-6">
      {/* Cabeçalho */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-[28px] sm:text-[32px] font-bold tracking-tight text-[#07162F]">
              Conversação
            </h1>
            <p className="text-[15px] text-[#667085] mt-1">
              Simulação guiada por roteiros prontos para treinar situações reais em voz alta.
            </p>
          </div>

          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-2xl bg-[#07162F] text-white text-xs font-bold shadow-sm">
            <CheckCircle2 className="w-4 h-4 text-[#D5A52E]" aria-hidden="true" />
            <span>
              {totalConcluidos} de {CONVERSACAO_CENARIOS.length} cenários praticados
            </span>
          </div>
        </div>
      </div>

      {/* Como funciona */}
      <div className="student-surface-card p-4 sm:p-5 flex items-start gap-3.5 bg-[#FFFDF8]">
        <div className="w-10 h-10 rounded-xl bg-[#EEE9FF] text-[#6038E8] flex items-center justify-center shrink-0">
          <BookOpen className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
        </div>
        <div className="text-xs sm:text-sm text-[#475467] leading-relaxed">
          <strong className="text-[#07162F]">Como praticar:</strong> Escolha um cenário, consulte o roteiro ou entre no modo prática selecionando o seu papel. Leia a fala anterior em voz alta, responda por conta própria e toque em <strong>&ldquo;Ver resposta&rdquo;</strong> para comparar com o diálogo.
        </div>
      </div>

      {/* Grade dos 6 cenários */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {CONVERSACAO_CENARIOS.map((cenario) => {
          const Icon = getScenarioIcon(cenario);
          const registro = progressoMap[cenario.id];
          const praticado = Boolean(registro);

          return (
            <Link
              key={cenario.id}
              href={`/aluno/conversacao/${cenario.id}`}
              className="student-surface-card p-5 flex flex-col justify-between gap-4 hover:border-[#6038E8]/55 transition-all group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6038E8]"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-11 h-11 rounded-2xl bg-[#EEE9FF] text-[#6038E8] flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">
                        Cenário {cenario.ordem} • {cenario.categoria}
                      </span>
                      <h2 className="text-lg font-bold text-[#07162F] group-hover:text-[#6038E8] transition-colors leading-snug">
                        {cenario.titulo}
                      </h2>
                    </div>
                  </div>

                  {praticado && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold shrink-0">
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Praticado</span>
                    </span>
                  )}
                </div>

                <p className="text-sm text-[#475467] leading-relaxed">
                  {cenario.situacao}
                </p>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {cenario.papeis.map((papel) => (
                    <span
                      key={papel.id}
                      className="px-2.5 py-1 rounded-lg bg-[#F8F6F0] border border-[#E7E4DD] text-[11px] font-semibold text-[#07162F]"
                    >
                      {papel.nome} ({papel.rotuloPt.replace(" (Você)", "")})
                    </span>
                  ))}
                  <span className="text-[11px] text-[#667085] ml-auto">
                    {cenario.falas.length} falas • {cenario.vocabulario.length} termos
                  </span>
                </div>
              </div>

              <div className="pt-3 border-t border-[#E7E4DD] flex items-center justify-between text-sm font-bold text-[#6038E8]">
                <span>{praticado ? "Praticar novamente" : "Abrir cenário"}</span>
                <ArrowRight
                  className="w-4 h-4 group-hover:translate-x-0.5 transition-transform"
                  strokeWidth={2}
                  aria-hidden="true"
                />
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
