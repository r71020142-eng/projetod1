"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  Check,
  X,
  Clock,
  LayoutGrid,
  ListChecks,
  HelpCircle,
  Send,
  Sparkles,
} from "lucide-react";
import {
  AtividadeAlunoResumo,
  QuestaoSanitizada,
  FeedbackImediatoQuestao,
} from "@/data/atividadeInterativaRepository";

interface GrammarExerciseViewProps {
  atividade: AtividadeAlunoResumo;
  questoes: QuestaoSanitizada[];
  respostas: Record<string, string>;
  feedbacks: Record<string, FeedbackImediatoQuestao>;
  verificandoId: string | null;
  segundosDecorridos: number;
  submitting: boolean;
  isImmediate: boolean;
  onSelectOption: (questaoId: string, alternativaId: string) => void;
  onFinishClick: () => void;
}

function formatTempo(segundos: number): string {
  const safe = Number.isFinite(segundos) && segundos > 0 ? segundos : 0;
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
}

function renderEnunciadoComLacuna(
  enunciado: string,
  chosenText: string | undefined,
  feedback: FeedbackImediatoQuestao | undefined
) {
  const parts = enunciado.split(/_{3,}/);
  if (parts.length <= 1) {
    return <span>{enunciado}</span>;
  }

  const slot = (() => {
    if (feedback) {
      return (
        <span
          className={`inline-flex items-center justify-center min-w-[60px] px-2.5 py-0.5 mx-1 rounded-lg border text-sm font-bold align-baseline transition-colors ${
            feedback.correta
              ? "bg-emerald-50 border-emerald-300 text-emerald-800"
              : "bg-rose-50 border-rose-300 text-rose-800"
          }`}
        >
          {chosenText || "?"}
        </span>
      );
    }

    if (chosenText) {
      return (
        <span className="inline-flex items-center justify-center min-w-[60px] px-2.5 py-0.5 mx-1 rounded-lg border border-[#E14D43]/40 bg-[#FFF5F4] text-[#C63D34] text-sm font-bold align-baseline">
          {chosenText}
        </span>
      );
    }

    return (
      <span
        aria-label="lacuna a preencher"
        className="inline-flex items-center justify-center min-w-[54px] px-2.5 py-0.5 mx-1 rounded-lg bg-[#EFECE5] border border-[#E0DBD0] text-[#7D838E] text-sm font-bold align-baseline"
      >
        ?
      </span>
    );
  })();

  return (
    <>
      {parts.map((part, idx) => (
        <React.Fragment key={idx}>
          <span>{part}</span>
          {idx < parts.length - 1 && slot}
        </React.Fragment>
      ))}
    </>
  );
}

export function GrammarExerciseView({
  atividade,
  questoes,
  respostas,
  feedbacks,
  verificandoId,
  segundosDecorridos,
  submitting,
  isImmediate,
  onSelectOption,
  onFinishClick,
}: GrammarExerciseViewProps) {
  const [modoVisualizacao, setModoVisualizacao] = useState<"grade" | "um_por_vez">("grade");
  const [indiceAtual, setIndiceAtual] = useState(0);

  const totalQuestoes = questoes.length;
  const respondidasCount = useMemo(
    () => questoes.filter((q) => Boolean(respostas[q.id])).length,
    [questoes, respostas]
  );

  const acertosImediatos = useMemo(
    () => Object.values(feedbacks).filter((f) => f.correta).length,
    [feedbacks]
  );

  const errosImediatos = useMemo(
    () => Object.values(feedbacks).filter((f) => !f.correta).length,
    [feedbacks]
  );

  const questaoAtual = questoes[Math.min(indiceAtual, Math.max(0, totalQuestoes - 1))];

  const renderCardQuestao = (q: QuestaoSanitizada, qIdx: number, large = false) => {
    const selectedId = respostas[q.id];
    const fb = feedbacks[q.id];
    const isChecking = verificandoId === q.id;
    const locked = Boolean(fb) || isChecking || submitting;
    const chosenAlt = q.alternativas.find((a) => a.id === (fb?.alternativaEscolhidaId || selectedId));

    return (
      <article
        key={q.id}
        className={`bg-white border border-[#EAE5DC] rounded-2xl ${
          large ? "p-6 sm:p-8" : "p-5"
        } shadow-[0_2px_12px_-4px_rgba(7,22,47,0.04)] flex flex-col justify-between gap-4`}
      >
        <div className="space-y-4">
          {/* Topo discreto com número e status */}
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#7D838E]">
              Questão {qIdx + 1} de {totalQuestoes}
            </span>
            {fb && (
              <span
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                  fb.correta
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    : "bg-rose-50 text-rose-700 border border-rose-200"
                }`}
              >
                {fb.correta ? (
                  <>
                    <Check className="w-3 h-3" aria-hidden="true" />
                    Correta
                  </>
                ) : (
                  <>
                    <X className="w-3 h-3" aria-hidden="true" />
                    Incorreta
                  </>
                )}
              </span>
            )}
          </div>

          {/* Frase com lacuna inline */}
          <p
            className={`${
              large ? "text-lg sm:text-xl" : "text-[15px] sm:text-base"
            } font-bold text-[#14171F] leading-relaxed`}
          >
            {renderEnunciadoComLacuna(q.enunciado, chosenAlt?.texto, fb)}
          </p>

          {/* Alternativas (botões 1, 2, 3...) */}
          <div
            role="radiogroup"
            aria-label={`Opções da questão ${qIdx + 1}`}
            className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1"
          >
            {q.alternativas.map((alt, altIdx) => {
              const isChosen = (fb?.alternativaEscolhidaId || selectedId) === alt.id;
              const isCorrectOption = fb ? fb.alternativaCorretaId === alt.id : false;
              const isWrongChosen = Boolean(fb && isChosen && !fb.correta);

              let btnStyle =
                "border-[#E5E0D7] bg-white text-[#252A34] hover:border-[#CFC7B9] hover:bg-[#FAF8F4]";
              let badgeStyle = "bg-[#F3EFE7] border-[#E5E0D7] text-[#555B66]";

              if (fb) {
                if (isCorrectOption) {
                  btnStyle = "border-emerald-300 bg-emerald-50/85 text-emerald-950 font-bold";
                  badgeStyle = "bg-emerald-600 border-emerald-600 text-white";
                } else if (isWrongChosen) {
                  btnStyle = "border-rose-300 bg-rose-50/85 text-rose-950 font-semibold";
                  badgeStyle = "bg-rose-600 border-rose-600 text-white";
                } else {
                  btnStyle = "border-[#EFECE5] bg-[#FAF9F6] text-[#8E939D] opacity-75";
                  badgeStyle = "bg-[#F4F1EA] border-[#E8E3D9] text-[#9CA2AD]";
                }
              } else if (isChosen) {
                btnStyle = "border-[#E14D43] bg-[#FFF5F4] text-[#14171F] font-semibold";
                badgeStyle = "bg-[#E14D43] border-[#E14D43] text-white";
              }

              return (
                <button
                  key={alt.id}
                  type="button"
                  role="radio"
                  aria-checked={isChosen}
                  disabled={locked}
                  onClick={() => onSelectOption(q.id, alt.id)}
                  className={`flex items-center gap-3 px-3.5 py-2.5 min-h-[46px] rounded-xl border text-left transition-all touch-manipulation focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E14D43] ${
                    !locked ? "cursor-pointer active:scale-[0.99]" : "cursor-default"
                  } ${btnStyle}`}
                >
                  <span
                    className={`w-6 h-6 rounded-full border text-[11px] font-bold flex items-center justify-center shrink-0 transition-colors ${badgeStyle}`}
                  >
                    {fb && isCorrectOption ? (
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : fb && isWrongChosen ? (
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      altIdx + 1
                    )}
                  </span>
                  <span className="text-sm leading-snug break-words">{alt.texto}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Explicação imediata curta após responder */}
        {fb?.explicacao && (
          <div className="p-3 rounded-xl bg-[#FAF8F4] border border-[#EAE5DC] text-xs text-[#4D525D] flex items-start gap-2 animate-in fade-in duration-150">
            <HelpCircle className="w-3.5 h-3.5 text-[#E14D43] shrink-0 mt-0.5" aria-hidden="true" />
            <p className="leading-relaxed">{fb.explicacao}</p>
          </div>
        )}
      </article>
    );
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-28 sm:pb-12 animate-in fade-in duration-200">
      {/* Cabeçalho estilo Grammar Drill */}
      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#EAE5DC] pb-4">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/aluno/atividades?categoria=Grammar"
            aria-label="Voltar para biblioteca de atividades"
            className="w-10 h-10 rounded-full border border-[#E5E0D7] bg-white hover:bg-[#FAF8F4] text-[#353A44] flex items-center justify-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E14D43] shrink-0"
          >
            <ChevronLeft className="w-5 h-5" aria-hidden="true" />
          </Link>

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-widest text-[#C63D34]">
                <Sparkles className="w-3 h-3" aria-hidden="true" />
                {atividade.categoria.toUpperCase()}
              </span>
              <span className="inline-flex items-center rounded-full border border-[#E5E0D7] bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#353A44]">
                {atividade.nivel}
              </span>
            </div>
            <h1 className="text-lg sm:text-xl font-extrabold text-[#14171F] truncate mt-0.5">
              {atividade.titulo}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Progresso */}
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#EAE5DC] bg-white px-3.5 py-1.5 text-xs font-bold text-[#252A34] tabular-nums">
            <span>
              {respondidasCount} de {totalQuestoes} respondidas
            </span>
          </span>

          {/* Cronômetro discreto */}
          <span className="hidden md:inline-flex items-center gap-1.5 rounded-full border border-[#EAE5DC] bg-white px-3 py-1.5 text-xs font-mono text-[#616773]">
            <Clock className="w-3.5 h-3.5 text-[#E14D43]" aria-hidden="true" />
            {formatTempo(segundosDecorridos)}
          </span>

          {/* Alternar entre Grade e Um por vez */}
          <div
            role="group"
            aria-label="Modo de exibição das questões"
            className="inline-flex items-center rounded-full border border-[#E5E0D7] bg-white p-0.5"
          >
            <button
              type="button"
              onClick={() => setModoVisualizacao("grade")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition-colors min-h-[34px] ${
                modoVisualizacao === "grade"
                  ? "bg-[#14171F] text-white"
                  : "text-[#4D525D] hover:bg-[#FAF8F4]"
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
              Todos
            </button>
            <button
              type="button"
              onClick={() => setModoVisualizacao("um_por_vez")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition-colors min-h-[34px] ${
                modoVisualizacao === "um_por_vez"
                  ? "bg-[#14171F] text-white"
                  : "text-[#4D525D] hover:bg-[#FAF8F4]"
              }`}
            >
              <ListChecks className="w-3.5 h-3.5" aria-hidden="true" />
              Um por vez
            </button>
          </div>
        </div>
      </header>

      {/* Sub-barra de instruções e placar ao vivo */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#FAF8F4] border border-[#EAE5DC] rounded-2xl px-4 py-3 text-xs text-[#4D525D]">
        <p>
          {atividade.descricao || atividade.instrucoes || "Escolha a alternativa que completa corretamente cada frase."}
          {isImmediate && " O resultado aparece na hora em que você clicar."}
        </p>

        {isImmediate && (acertosImediatos > 0 || errosImediatos > 0) && (
          <div className="flex items-center gap-3 font-bold shrink-0">
            <span className="text-emerald-700">{acertosImediatos} acerto(s)</span>
            <span className="text-rose-700">{errosImediatos} erro(s)</span>
          </div>
        )}
      </div>

      {/* Barra segmentada de progresso */}
      {totalQuestoes > 0 && (
        <div
          className="grid gap-1.5"
          style={{ gridTemplateColumns: `repeat(${totalQuestoes}, minmax(0, 1fr))` }}
          aria-label={`Progresso: ${respondidasCount} de ${totalQuestoes} questões`}
        >
          {questoes.map((q, idx) => {
            const fb = feedbacks[q.id];
            const selected = Boolean(respostas[q.id]);
            let barClass = "bg-[#E3DFD7]";
            if (fb) {
              barClass = fb.correta ? "bg-emerald-500" : "bg-rose-400";
            } else if (selected) {
              barClass = "bg-[#E14D43]";
            } else if (modoVisualizacao === "um_por_vez" && idx === indiceAtual) {
              barClass = "bg-[#14171F]/40";
            }
            return <div key={`prog-${q.id}`} className={`h-1.5 rounded-full transition-colors ${barClass}`} />;
          })}
        </div>
      )}

      {/* Conteúdo principal: Grade 2 colunas ou Um por vez */}
      {modoVisualizacao === "grade" ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {questoes.map((q, idx) => renderCardQuestao(q, idx, false))}
        </div>
      ) : (
        questaoAtual && (
          <div className="max-w-2xl mx-auto space-y-4">
            {renderCardQuestao(questaoAtual, indiceAtual, true)}

            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setIndiceAtual((prev) => Math.max(0, prev - 1))}
                disabled={indiceAtual === 0}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full border border-[#E5E0D7] bg-white text-xs sm:text-sm font-bold text-[#252A34] hover:bg-[#FAF8F4] disabled:opacity-40 min-h-[44px]"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
                Anterior
              </button>

              <div className="flex items-center gap-1 flex-wrap justify-center">
                {questoes.map((q, idx) => {
                  const fb = feedbacks[q.id];
                  const active = idx === indiceAtual;
                  return (
                    <button
                      key={`jump-${q.id}`}
                      type="button"
                      onClick={() => setIndiceAtual(idx)}
                      aria-label={`Ir para questão ${idx + 1}`}
                      className={`w-7 h-7 rounded-full text-[11px] font-bold transition-all ${
                        active
                          ? "bg-[#14171F] text-white scale-105"
                          : fb
                          ? fb.correta
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-rose-100 text-rose-800"
                          : "bg-white border border-[#E5E0D7] text-[#555B66] hover:bg-[#FAF8F4]"
                      }`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setIndiceAtual((prev) => Math.min(totalQuestoes - 1, prev + 1))}
                disabled={indiceAtual >= totalQuestoes - 1}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full border border-[#E5E0D7] bg-white text-xs sm:text-sm font-bold text-[#252A34] hover:bg-[#FAF8F4] disabled:opacity-40 min-h-[44px]"
              >
                Próxima
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        )
      )}

      {/* Rodapé fixo no mobile / integrado no desktop */}
      <div className="fixed inset-x-0 bottom-0 z-30 bg-white/95 backdrop-blur-xl border-t border-[#EAE5DC] p-3 pb-[max(0.75rem,env(safe-area-inset-bottom,0px))] shadow-[0_-8px_24px_rgba(7,19,46,0.08)] sm:static sm:bg-transparent sm:backdrop-blur-none sm:shadow-none sm:p-0 sm:pt-4 sm:border-t sm:border-[#EAE5DC] flex items-center justify-between gap-3">
        <span className="text-xs font-semibold text-[#616773]">
          {respondidasCount} de {totalQuestoes} respondidas
        </span>

        <button
          type="button"
          onClick={onFinishClick}
          disabled={submitting}
          className="inline-flex items-center justify-center gap-2 px-6 py-2.5 bg-[#E14D43] hover:bg-[#CA3F36] text-white text-xs sm:text-sm font-bold rounded-full transition-all shadow-xs focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E14D43] focus-visible:ring-offset-2 min-h-[44px] active:scale-[0.98]"
        >
          <Send className="w-4 h-4" aria-hidden="true" />
          <span>{isImmediate ? "Finalizar e Ver Nota" : "Finalizar e Enviar"}</span>
        </button>
      </div>
    </div>
  );
}
