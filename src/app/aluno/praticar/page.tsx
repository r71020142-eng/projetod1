"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  BookOpen,
  GalleryHorizontalEnd,
  Mic2,
  ArrowRight,
  Clock,
  CheckCircle2,
  PlayCircle,
  Sparkles,
} from "lucide-react";
import { Baralho, SelfPresentation } from "@/types";
import {
  atividadeInterativaRepository,
  AtividadeAlunoResumo,
} from "@/data/atividadeInterativaRepository";
import {
  baralhoRepository,
  turmaRepository,
  progressoCartaoRepository,
} from "@/data/api";
import { selfPresentationRepository } from "@/data/selfPresentationRepository";
import { useAlunoIdentity } from "@/app/aluno/AlunoLayoutClient";
import {
  StudentSection,
  StudentHubSkeleton,
  StudentErrorState,
} from "@/components/aluno/app";

const DEMO_ALUNO_ID = "alu-001";

export default function AlunoPraticarHubPage() {
  const identity = useAlunoIdentity();
  const alunoId = identity?.isRealAuth
    ? identity.alunoId || ""
    : identity?.alunoId || DEMO_ALUNO_ID;

  const [atividades, setAtividades] = useState<AtividadeAlunoResumo[]>([]);
  const [baralhos, setBaralhos] = useState<Baralho[]>([]);
  const [revisoesMap, setRevisoesMap] = useState<Record<string, number>>({});
  const [presentations, setPresentations] = useState<SelfPresentation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const carregarDados = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ativs, turmas, sps] = await Promise.all([
        atividadeInterativaRepository.listarParaAluno().catch(() => []),
        alunoId ? turmaRepository.listarPorAluno(alunoId).catch(() => []) : Promise.resolve([]),
        alunoId ? selfPresentationRepository.listarParaAluno(alunoId).catch(() => []) : Promise.resolve([]),
      ]);

      setAtividades(ativs);
      setPresentations(sps);

      if (alunoId) {
        const turmaIds = turmas.map((t) => t.id);
        const decks = await baralhoRepository
          .getBaralhosAluno(alunoId, turmaIds)
          .catch(() => []);
        setBaralhos(decks);

        const contagens: Record<string, number> = {};
        await Promise.all(
          decks.map(async (b) => {
            try {
              const fila = await progressoCartaoRepository.obterFilaEstudoBaralho(
                alunoId,
                b.id,
                b.limiteDiarioNovos
              );
              contagens[b.id] =
                fila.totalVencidos + fila.totalAprendendo + fila.totalNovos;
            } catch {
              contagens[b.id] = 0;
            }
          })
        );
        setRevisoesMap(contagens);
      }
    } catch (err) {
      console.error("Erro ao carregar hub de prática:", err);
      setError("Não foi possível carregar suas práticas no momento.");
    } finally {
      setLoading(false);
    }
  }, [alunoId]);

  useEffect(() => {
    carregarDados();
  }, [carregarDados]);

  if (loading) {
    return <StudentHubSkeleton />;
  }

  if (error) {
    return <StudentErrorState message={error} onRetry={carregarDados} />;
  }

  const pendentes = atividades.filter((a) => a.statusAluno !== "concluida");
  const atividadeDestaque =
    pendentes.find((a) => a.statusAluno === "em_andamento") || pendentes[0];
  const atividadesGrammar = atividades.filter(
    (a) => a.tipo === "multipla_escolha" || a.categoria.toLowerCase().includes("grammar")
  );
  const atividadesLeitura = atividades.filter(
    (a) => a.tipo !== "multipla_escolha" && !a.categoria.toLowerCase().includes("grammar")
  );
  const readingPreviewSource = atividadesLeitura.filter((a) => a.statusAluno !== "concluida");
  const atividadesPreview = (
    readingPreviewSource.length > 0 ? readingPreviewSource : atividadesLeitura
  ).slice(0, 6);
  const grammarPreviewSource = atividadesGrammar.filter((a) => a.statusAluno !== "concluida");
  const grammarPreview = (
    grammarPreviewSource.length > 0 ? grammarPreviewSource : atividadesGrammar
  ).slice(0, 6);
  const totalRevisoesFlashcards = Object.values(revisoesMap).reduce(
    (sum, n) => sum + n,
    0
  );
  const apresentacaoAtiva = presentations[0] || null;

  return (
    <div className="space-y-7 pt-1">
      {/* Cabeçalho do Hub */}
      <div className="space-y-1">
        <h1 className="text-[28px] sm:text-[32px] font-bold tracking-tight text-[#07162F]">
          Praticar
        </h1>
        <p className="text-[15px] text-[#667085]">
          Escolha entre atividades interativas, flashcards e prática oral.
        </p>
      </div>

      {/* Destaque imediato quando existir atividade em andamento ou pendente */}
      {atividadeDestaque && (
        <section aria-label="Próxima prática recomendada">
          <div className="student-today-card rounded-[20px] p-5 sm:p-6 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#D5A52E]">
                {atividadeDestaque.statusAluno === "em_andamento"
                  ? "EM ANDAMENTO"
                  : atividadeDestaque.categoria.toUpperCase()}
              </p>
              <h2 className="text-lg sm:text-xl font-bold text-white line-clamp-2">
                {atividadeDestaque.titulo}
              </h2>
              <p className="text-xs sm:text-sm text-white/80 flex items-center gap-2">
                <span>Nível {atividadeDestaque.nivel}</span>
                {atividadeDestaque.tempoEstimadoMinutos ? (
                  <>
                    <span>•</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                      {atividadeDestaque.tempoEstimadoMinutos} min
                    </span>
                  </>
                ) : null}
              </p>
            </div>

            <Link
              href={
                atividadeDestaque.statusAluno === "em_andamento"
                  ? `/aluno/atividades/${atividadeDestaque.id}/realizar`
                  : `/aluno/atividades/${atividadeDestaque.id}`
              }
              className="inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-[16px] bg-[#6038E8] hover:bg-[#7047F5] text-white text-sm font-bold shrink-0 shadow-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <PlayCircle className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              <span>
                {atividadeDestaque.statusAluno === "em_andamento"
                  ? "Continuar agora"
                  : "Iniciar prática"}
              </span>
            </Link>
          </div>
        </section>
      )}

      {/* 1. Atividades Interativas */}
      <StudentSection
        title="Atividades"
        actionLabel="Ver biblioteca"
        actionHref="/aluno/atividades"
      >
        {atividadesPreview.length === 0 ? (
          <div className="student-surface-card p-5 text-sm text-[#667085] flex items-center justify-between gap-3">
            <span>Nenhuma atividade disponível no momento.</span>
            <Link
              href="/aluno/atividades"
              className="font-semibold text-[#6038E8] hover:underline shrink-0"
            >
              Explorar
            </Link>
          </div>
        ) : (
          <div
            className={
              atividadesPreview.length > 3
                ? "flex overflow-x-auto snap-x snap-mandatory gap-3 -mx-5 px-5 pb-2 sm:mx-0 sm:px-0 sm:grid sm:grid-cols-2 lg:grid-cols-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                : "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"
            }
          >
            {atividadesPreview.map((atv) => (
              <Link
                key={atv.id}
                href={`/aluno/atividades/${atv.id}`}
                className="snap-start shrink-0 min-w-[250px] sm:min-w-0 student-surface-card p-4 flex flex-col justify-between gap-3 hover:border-[#6038E8]/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6038E8]"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#EEE9FF] text-[#6038E8]">
                      <BookOpen className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                      {atv.nivel}
                    </span>
                    {atv.statusAluno === "concluida" && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#16A36A]">
                        <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                        Concluída
                      </span>
                    )}
                  </div>
                  <h3 className="text-[16px] font-bold text-[#07162F] line-clamp-2 leading-snug">
                    {atv.titulo}
                  </h3>
                  <p className="text-xs text-[#667085] line-clamp-1">{atv.categoria}</p>
                </div>

                <span className="inline-flex items-center gap-1 text-xs font-bold text-[#6038E8]">
                  <span>
                    {atv.statusAluno === "em_andamento"
                      ? "Retomar"
                      : atv.statusAluno === "concluida"
                        ? "Revisar"
                        : "Praticar"}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                </span>
              </Link>
            ))}
          </div>
        )}
      </StudentSection>

      {/* 2. Grammar Interativo (A1–C2) */}
      <StudentSection
        title="Grammar"
        actionLabel="Ver todos"
        actionHref="/aluno/atividades?categoria=Grammar"
      >
        {grammarPreview.length === 0 ? (
          <div className="student-surface-card p-5 text-sm text-[#667085] flex items-center justify-between gap-3">
            <span>Nenhum exercício de gramática disponível no momento.</span>
            <Link
              href="/aluno/atividades?categoria=Grammar"
              className="font-semibold text-[#6038E8] hover:underline shrink-0"
            >
              Explorar
            </Link>
          </div>
        ) : (
          <div
            className={
              grammarPreview.length > 3
                ? "flex overflow-x-auto snap-x snap-mandatory gap-3 -mx-5 px-5 pb-2 sm:mx-0 sm:px-0 sm:grid sm:grid-cols-2 lg:grid-cols-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                : "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"
            }
          >
            {grammarPreview.map((atv) => (
              <Link
                key={atv.id}
                href={`/aluno/atividades/${atv.id}/realizar`}
                className="snap-start shrink-0 min-w-[250px] sm:min-w-0 student-surface-card p-4 flex flex-col justify-between gap-3 hover:border-[#6038E8]/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6038E8]"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#FAF2DD] text-[#9A6816]">
                      <Sparkles className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                      {atv.nivel}
                    </span>
                    {atv.statusAluno === "concluida" && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#16A36A]">
                        <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                        Concluída
                      </span>
                    )}
                  </div>
                  <h3 className="text-[16px] font-bold text-[#07162F] line-clamp-2 leading-snug">
                    {atv.titulo}
                  </h3>
                  <p className="text-xs text-[#667085] line-clamp-1">
                    {atv.questoes?.length || 10} lacunas • Correção na hora
                  </p>
                </div>

                <span className="inline-flex items-center gap-1 text-xs font-bold text-[#6038E8]">
                  <span>Praticar gramática</span>
                  <ArrowRight className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                </span>
              </Link>
            ))}
          </div>
        )}
      </StudentSection>

      {/* 3. Flashcards / Memorização SRS */}
      <StudentSection
        title={`Flashcards${totalRevisoesFlashcards > 0 ? ` (${totalRevisoesFlashcards} hoje)` : ""}`}
        actionLabel="Todos os baralhos"
        actionHref="/aluno/flashcards"
      >
        {baralhos.length === 0 ? (
          <div className="student-surface-card p-5 text-sm text-[#667085] flex items-center justify-between gap-3">
            <span>Nenhum baralho liberado ainda.</span>
            <Link
              href="/aluno/flashcards"
              className="font-semibold text-[#6038E8] hover:underline shrink-0"
            >
              Ver flashcards
            </Link>
          </div>
        ) : (
          <div
            className={
              baralhos.length > 3
                ? "flex overflow-x-auto snap-x snap-mandatory gap-3 -mx-5 px-5 pb-2 sm:mx-0 sm:px-0 sm:grid sm:grid-cols-2 lg:grid-cols-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                : "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"
            }
          >
            {baralhos.slice(0, 6).map((deck) => {
              const pendentesDeck = revisoesMap[deck.id] || 0;
              return (
                <Link
                  key={deck.id}
                  href={`/aluno/flashcards/${deck.id}/estudar`}
                  className="snap-start shrink-0 min-w-[240px] sm:min-w-0 student-surface-card p-4 flex flex-col justify-between gap-3 hover:border-[#6038E8]/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6038E8]"
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="w-9 h-9 rounded-xl bg-[#EEE9FF] text-[#6038E8] flex items-center justify-center shrink-0">
                        <GalleryHorizontalEnd className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                      </span>
                      {pendentesDeck > 0 && (
                        <span className="px-2.5 py-0.5 rounded-full bg-[#EEE9FF] text-[#6038E8] text-[11px] font-bold">
                          {pendentesDeck} p/ hoje
                        </span>
                      )}
                    </div>
                    <h3 className="text-[16px] font-bold text-[#07162F] line-clamp-1 pt-1">
                      {deck.nome}
                    </h3>
                    {deck.descricao && (
                      <p className="text-xs text-[#667085] line-clamp-2">{deck.descricao}</p>
                    )}
                  </div>

                  <span className="inline-flex items-center gap-1 text-xs font-bold text-[#6038E8]">
                    <span>Estudar agora</span>
                    <ArrowRight className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                  </span>
                </Link>
              );
            })}
          </div>
        )}
      </StudentSection>

      {/* 3. Conversação Guiada & Self Presentation */}
      <StudentSection
        title="Conversação"
        actionLabel="Abrir módulo"
        actionHref="/aluno/conversacao"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="student-surface-card p-5 flex flex-col justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <span className="w-11 h-11 rounded-2xl bg-[#EEE9FF] text-[#6038E8] flex items-center justify-center shrink-0">
                <BookOpen className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h3 className="text-[17px] font-bold text-[#07162F] leading-snug">
                  Roteiros de Conversação
                </h3>
                <p className="text-sm text-[#667085] mt-0.5">
                  Treine diálogos guiados de restaurante, aeroporto, voo e hotel com vocabulário traduzido.
                </p>
              </div>
            </div>

            <Link
              href="/aluno/conversacao"
              className="inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-[16px] bg-[#6038E8] hover:bg-[#4F2AD1] text-white text-sm font-bold shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6038E8]"
            >
              <span>Praticar diálogos</span>
              <ArrowRight className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
            </Link>
          </div>

          <div className="student-surface-card p-5 flex flex-col justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <span className="w-11 h-11 rounded-2xl bg-[#EEE9FF] text-[#6038E8] flex items-center justify-center shrink-0">
                <Mic2 className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <h3 className="text-[17px] font-bold text-[#07162F] leading-snug">
                  {apresentacaoAtiva ? apresentacaoAtiva.titulo : "Self Presentation"}
                </h3>
                <p className="text-sm text-[#667085] mt-0.5">
                  {apresentacaoAtiva
                    ? `Versão ${apresentacaoAtiva.versao} • Status atual disponível para acompanhamento`
                    : "Envie sua apresentação oral em vídeo para receber retorno pedagógico."}
                </p>
              </div>
            </div>

            <Link
              href={
                apresentacaoAtiva
                  ? `/aluno/self-presentation/${apresentacaoAtiva.id}`
                  : "/aluno/self-presentation"
              }
              className="inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-[16px] bg-[#07162F] hover:bg-[#0B2146] text-white text-sm font-bold shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6038E8]"
            >
              <span>{apresentacaoAtiva ? "Acessar envio" : "Enviar apresentação"}</span>
              <ArrowRight className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </StudentSection>
    </div>
  );
}
