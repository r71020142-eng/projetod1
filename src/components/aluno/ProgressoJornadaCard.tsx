"use client";

import React from "react";
import Link from "next/link";
import { ProgressoJornadaAluno } from "@/types";
import { StatusProgressoModuloBadge } from "@/components/admin/AvaliacaoBadges";
import {
  Compass,
  Check,
  Play,
  Lock,
  ArrowRight,
  ShieldAlert,
  Award,
  Route,
} from "lucide-react";

interface ProgressoJornadaCardProps {
  progresso?: ProgressoJornadaAluno;
}

export function ProgressoJornadaCard({ progresso }: ProgressoJornadaCardProps) {
  if (!progresso) {
    return (
      <div className="bg-white rounded-3xl p-6 border border-[#DDDDE5] shadow-xs">
        <div className="flex items-center gap-3 text-slate-400">
          <Compass className="w-5 h-5" />
          <p className="text-sm">Jornada pedagógica em carregamento...</p>
        </div>
      </div>
    );
  }

  const {
    programaNome,
    etapaAtualNome,
    moduloAtualNome,
    statusModuloAtual,
    percentualConclusaoModulo,
    totalCriteriosAplicaveis,
    criteriosCumpridos,
    criteriosCumpridosDescricoes,
    criteriosPendentesDescricoes,
  } = progresso;

  const percentualLimpo = Math.min(Math.max(Math.round(percentualConclusaoModulo), 0), 100);

  // Combina marcos concluídos + atual + próximos em uma trilha visual contínua
  type TrilhaNode = {
    id: string;
    titulo: string;
    estado: "concluido" | "atual" | "bloqueado";
  };

  const nodes: TrilhaNode[] = [
    ...criteriosCumpridosDescricoes.map((desc, idx) => ({
      id: `done-${idx}`,
      titulo: desc,
      estado: "concluido" as const,
    })),
    ...criteriosPendentesDescricoes.map((desc, idx) => ({
      id: `pend-${idx}`,
      titulo: desc,
      estado: idx === 0 ? ("atual" as const) : ("bloqueado" as const),
    })),
  ];

  return (
    <div className="rounded-3xl border border-[#DDDDE5] bg-white shadow-xs overflow-hidden">
      {/* Hero Banner do Módulo Atual (Visual estilo App) */}
      <div className="relative bg-[#06142C] text-white p-5 sm:p-6 overflow-hidden">
        <div
          className="absolute right-0 top-0 bottom-0 w-1/2 bg-[url('/assets/mtd/mtd-world-map-overlay.webp')] bg-contain bg-no-repeat bg-right opacity-25 pointer-events-none"
          aria-hidden="true"
        />
        <div className="relative z-10 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[#5B2FE8]/30 border border-[#EDB84E]/40 flex items-center justify-center text-[#EDB84E] shrink-0">
                <Compass className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[10px] font-bold tracking-[0.2em] text-[#EDB84E] uppercase block">
                  {programaNome} • {etapaAtualNome}
                </span>
                <h2 className="text-lg sm:text-xl font-serif font-bold text-white leading-tight mt-0.5">
                  {moduloAtualNome}
                </h2>
              </div>
            </div>

            <StatusProgressoModuloBadge status={statusModuloAtual} />
          </div>

          {/* Barra de progresso hero */}
          <div className="space-y-2 bg-white/5 border border-white/10 rounded-2xl p-3.5 sm:p-4 backdrop-blur-xs">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-200">
                Progresso do Módulo
              </span>
              <span className="font-extrabold text-[#EDB84E] text-sm">
                {totalCriteriosAplicaveis > 0
                  ? `${percentualLimpo}% concluído`
                  : "Em andamento"}
              </span>
            </div>

            <div
              className="w-full bg-white/15 h-2.5 rounded-full overflow-hidden"
              role="progressbar"
              aria-valuenow={percentualLimpo}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <div
                className="h-full bg-gradient-to-r from-[#5B2FE8] via-[#7047F5] to-[#EDB84E] rounded-full transition-all duration-500"
                style={{ width: `${percentualLimpo}%` }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300 pt-0.5">
              <span>
                {criteriosCumpridos} de {totalCriteriosAplicaveis} etapas concluídas
              </span>
              {statusModuloAtual === "aguardando_validacao" && (
                <span className="text-[#EDB84E] font-semibold flex items-center gap-1">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  Aguardando validação docente
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Corpo: Trilha Visual Conectada */}
      <div className="p-5 sm:p-6 space-y-5">
        {statusModuloAtual === "aguardando_validacao" && (
          <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2.5">
            <Award className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
            <div>
              <p className="font-bold">Parabéns! Você concluiu todas as etapas deste módulo.</p>
              <p className="text-amber-800 text-[11px] mt-0.5">
                Seu professor está revisando sua evolução para liberar o próximo módulo da sua trilha.
              </p>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
            <Route className="w-3.5 h-3.5 text-[#6038E8]" strokeWidth={1.75} aria-hidden="true" />
            <span>Trilha de Etapas do Módulo</span>
          </h3>
          <span className="text-[11px] font-semibold text-slate-500">
            {nodes.length} {nodes.length === 1 ? "etapa" : "etapas"}
          </span>
        </div>

        {nodes.length === 0 ? (
          <div className="p-5 rounded-2xl bg-[#FAF8F3] border border-[#E5E2DA] text-center space-y-2">
            <p className="text-xs font-semibold text-[#07132E]">
              Continue praticando para desbloquear novas etapas na sua trilha!
            </p>
            <Link
              href="/aluno/atividades"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#5B2FE8] text-white text-xs font-bold shadow-xs active:scale-95 transition"
            >
              <span>Ir para Atividades</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        ) : (
          <ol className="relative space-y-0" aria-label="Trilha de aprendizado">
            {nodes.map((node, index) => {
              const isLast = index === nodes.length - 1;
              const isDone = node.estado === "concluido";
              const isCurrent = node.estado === "atual";

              return (
                <li key={node.id} className="relative flex gap-3.5 pb-4 last:pb-0">
                  {/* Linha vertical conectora */}
                  {!isLast && (
                    <div
                      className={`absolute left-[17px] top-9 bottom-0 w-0.5 ${
                        isDone
                          ? "bg-emerald-400"
                          : isCurrent
                          ? "bg-gradient-to-b from-[#5B2FE8] to-slate-200"
                          : "border-l-2 border-dashed border-slate-200 bg-transparent"
                      }`}
                      aria-hidden="true"
                    />
                  )}

                  {/* Nó circular da etapa */}
                  <div className="relative shrink-0 mt-0.5">
                    {isCurrent && (
                      <span
                        className="absolute inset-0 rounded-full bg-[#5B2FE8]/30 animate-ping"
                        aria-hidden="true"
                      />
                    )}
                    <div
                      className={`relative z-10 w-9 h-9 rounded-full flex items-center justify-center border-2 shadow-2xs ${
                        isDone
                          ? "bg-emerald-500 border-emerald-500 text-white"
                          : isCurrent
                          ? "bg-[#5B2FE8] border-[#5B2FE8] text-white ring-4 ring-[#5B2FE8]/15"
                          : "bg-slate-100 border-slate-200 text-slate-400"
                      }`}
                    >
                      {isDone ? (
                        <Check className="w-4 h-4 stroke-[2.8]" />
                      ) : isCurrent ? (
                        <Play className="w-3.5 h-3.5 fill-white ml-0.5" />
                      ) : (
                        <Lock className="w-3.5 h-3.5" />
                      )}
                    </div>
                  </div>

                  {/* Card da Etapa */}
                  <div
                    className={`flex-1 min-w-0 rounded-2xl p-3.5 border transition-all ${
                      isDone
                        ? "bg-emerald-50/40 border-emerald-200/70"
                        : isCurrent
                        ? "bg-[#5B2FE8]/5 border-[#5B2FE8]/30 shadow-2xs"
                        : "bg-slate-50/70 border-slate-200/70 opacity-85"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                      <span
                        className={`text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                          isDone
                            ? "bg-emerald-100 text-emerald-800"
                            : isCurrent
                            ? "bg-[#5B2FE8] text-white"
                            : "bg-slate-200/80 text-slate-600"
                        }`}
                      >
                        {isDone
                          ? `Etapa ${index + 1} • Concluída`
                          : isCurrent
                          ? `Etapa ${index + 1} • Em foco agora`
                          : `Etapa ${index + 1} • Próxima`}
                      </span>
                    </div>

                    <p
                      className={`text-xs sm:text-sm font-semibold leading-snug ${
                        isCurrent ? "text-[#07132E]" : "text-slate-700"
                      }`}
                    >
                      {node.titulo}
                    </p>

                    {isCurrent && (
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        <Link
                          href="/aluno/atividades"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#5B2FE8] hover:bg-[#7047F5] text-white text-[11px] font-bold transition active:scale-95"
                        >
                          <span>Praticar agora</span>
                          <ArrowRight className="w-3 h-3" />
                        </Link>
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        )}

        {/* Rodapé / Link rápido */}
        <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span className="text-xs text-slate-500">
            Avanço baseado nos critérios pedagógicos da Juno Academy.
          </span>
          <Link
            href="/aluno/avaliacoes"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#5B2FE8] hover:text-[#7047F5] transition"
          >
            <span>Ver Minhas Avaliações</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>
    </div>
  );
}
