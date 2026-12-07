"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Eye,
  EyeOff,
  MessagesSquare,
  RotateCcw,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { getConversacaoCenarioById } from "@/data/conversacaoCenarios";
import { conversacaoProgressRepository } from "@/data/conversacaoProgressRepository";
import { useAlunoIdentity } from "@/app/aluno/AlunoLayoutClient";

type ModoVisualizacao = "pratica" | "roteiro";

export default function AlunoConversacaoCenarioPage() {
  const params = useParams();
  const cenarioId = Array.isArray(params.id) ? params.id[0] : params.id || "";
  const cenario = getConversacaoCenarioById(cenarioId);

  const identity = useAlunoIdentity();
  const alunoId = identity?.isRealAuth
    ? identity.alunoId || identity.id
    : identity?.alunoId || "alu-001";

  const [modo, setModo] = useState<ModoVisualizacao>("pratica");
  const [papelSelecionadoId, setPapelSelecionadoId] = useState<string>(
    cenario?.papelPadraoAlunoId || cenario?.papeis[0]?.id || ""
  );
  const [indiceAtual, setIndiceAtual] = useState(0);
  const [respostaRevelada, setRespostaRevelada] = useState(false);
  const [mostrarVocabulario, setMostrarVocabulario] = useState(false);
  const [praticado, setPraticado] = useState(false);
  const [salvandoPratica, setSalvandoPratica] = useState(false);

  const carregarStatusCenario = useCallback(async () => {
    if (!alunoId || !cenario) return;
    const mapa = await conversacaoProgressRepository.listarProgressoAluno(alunoId);
    setPraticado(Boolean(mapa[cenario.id]));
  }, [alunoId, cenario]);

  useEffect(() => {
    if (cenario) {
      setPapelSelecionadoId(cenario.papelPadraoAlunoId || cenario.papeis[0]?.id || "");
      setIndiceAtual(0);
      setRespostaRevelada(false);
    }
    carregarStatusCenario();
  }, [cenario, carregarStatusCenario]);

  if (!cenario) {
    return (
      <div className="max-w-2xl mx-auto py-12 text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-[#EEE9FF] text-[#6038E8] flex items-center justify-center mx-auto">
          <MessagesSquare className="w-7 h-7" />
        </div>
        <h1 className="text-xl font-bold text-[#07162F]">Cenário não encontrado</h1>
        <p className="text-sm text-[#667085]">
          O cenário de conversação solicitado não existe.
        </p>
        <Link
          href="/aluno/conversacao"
          className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-[#6038E8] text-white text-sm font-bold"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Voltar para Conversação</span>
        </Link>
      </div>
    );
  }

  const falas = cenario.falas;
  const totalFalas = falas.length;
  const falaAtual = falas[indiceAtual];
  const isFalaDoAluno = falaAtual?.papelId === papelSelecionadoId;
  const ultimaFala = indiceAtual === totalFalas - 1;
  const turnoConcluido = !isFalaDoAluno || respostaRevelada;
  const cenarioFinalizado = ultimaFala && turnoConcluido;

  const falasAnteriores = falas.slice(0, indiceAtual);
  const falaImediataAnterior = indiceAtual > 0 ? falas[indiceAtual - 1] : null;
  const papelAtivoObj = cenario.papeis.find((p) => p.id === papelSelecionadoId);

  const handleTrocarPapel = (novoPapelId: string) => {
    setPapelSelecionadoId(novoPapelId);
    setIndiceAtual(0);
    setRespostaRevelada(false);
  };

  const handleAvancar = () => {
    if (indiceAtual < totalFalas - 1) {
      setIndiceAtual((prev) => prev + 1);
      setRespostaRevelada(false);
    }
  };

  const handleVoltar = () => {
    if (indiceAtual > 0) {
      const prevIdx = indiceAtual - 1;
      setIndiceAtual(prevIdx);
      setRespostaRevelada(falas[prevIdx]?.papelId === papelSelecionadoId);
    }
  };

  const handleReiniciar = () => {
    setIndiceAtual(0);
    setRespostaRevelada(false);
  };

  const handleMarcarPraticado = async () => {
    if (!alunoId || salvandoPratica) return;
    setSalvandoPratica(true);
    try {
      await conversacaoProgressRepository.marcarCenarioPraticado({
        alunoId,
        cenarioId: cenario.id,
        cenarioTitulo: cenario.titulo,
        papelId: papelSelecionadoId,
      });
      setPraticado(true);
    } finally {
      setSalvandoPratica(false);
    }
  };

  return (
    <div className="space-y-6 pt-1 pb-8 max-w-4xl mx-auto">
      {/* Cabeçalho do Cenário */}
      <div className="student-surface-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-[#EEE9FF] text-[#6038E8] text-[11px] font-bold uppercase tracking-wider">
                Cenário {cenario.ordem} • {cenario.categoria}
              </span>
              {praticado && (
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold">
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Praticado</span>
                </span>
              )}
            </div>
            <h1 className="text-2xl sm:text-[28px] font-bold text-[#07162F] tracking-tight">
              {cenario.titulo}
            </h1>
            <p className="text-sm text-[#475467] leading-relaxed">
              {cenario.situacao}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setMostrarVocabulario((prev) => !prev)}
            className={`inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl text-xs font-bold border transition-colors shrink-0 ${
              mostrarVocabulario
                ? "bg-[#07162F] text-white border-[#07162F]"
                : "bg-white text-[#07162F] border-[#E7E4DD] hover:border-[#6038E8]"
            }`}
          >
            {mostrarVocabulario ? (
              <EyeOff className="w-4 h-4 text-[#D5A52E]" aria-hidden="true" />
            ) : (
              <Eye className="w-4 h-4 text-[#6038E8]" aria-hidden="true" />
            )}
            <span>
              {mostrarVocabulario
                ? "Ocultar vocabulário e traduções"
                : `Ver vocabulário (${cenario.vocabulario.length})`}
            </span>
          </button>
        </div>

        {/* Seletor de Modo + Papel */}
        <div className="pt-3 border-t border-[#E7E4DD] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex rounded-xl bg-[#F8F6F0] p-1 border border-[#E7E4DD] self-start">
            <button
              type="button"
              onClick={() => setModo("pratica")}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors ${
                modo === "pratica"
                  ? "bg-[#6038E8] text-white shadow-xs"
                  : "text-[#475467] hover:text-[#07162F]"
              }`}
            >
              Modo Prática Guiada
            </button>
            <button
              type="button"
              onClick={() => setModo("roteiro")}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors ${
                modo === "roteiro"
                  ? "bg-[#6038E8] text-white shadow-xs"
                  : "text-[#475467] hover:text-[#07162F]"
              }`}
            >
              Roteiro Completo ({totalFalas} falas)
            </button>
          </div>

          {modo === "pratica" && (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-[#667085] flex items-center gap-1">
                <UserCheck className="w-3.5 h-3.5 text-[#6038E8]" aria-hidden="true" />
                Seu papel:
              </span>
              {cenario.papeis.map((papel) => {
                const ativo = papel.id === papelSelecionadoId;
                return (
                  <button
                    key={papel.id}
                    type="button"
                    onClick={() => handleTrocarPapel(papel.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                      ativo
                        ? "bg-[#07162F] text-white border-[#07162F]"
                        : "bg-white text-[#07162F] border-[#E7E4DD] hover:border-[#6038E8]"
                    }`}
                  >
                    {papel.nome} ({papel.rotuloPt.replace(" (Você)", "")})
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Vocabulário e Traduções (revelável / ocultável) */}
      {mostrarVocabulario && (
        <section
          aria-label="Vocabulário e traduções do cenário"
          className="student-surface-card p-5 sm:p-6 space-y-4 bg-[#FFFDF8]"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#6038E8]" aria-hidden="true" />
              <h2 className="text-sm font-bold text-[#07162F] uppercase tracking-wider">
                Expressões e Vocabulário do Cenário
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setMostrarVocabulario(false)}
              className="text-xs font-semibold text-[#667085] hover:text-[#07162F] underline"
            >
              Ocultar
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {cenario.vocabulario.map((item, idx) => (
              <div
                key={`${item.termo}-${idx}`}
                className="p-3 rounded-xl bg-white border border-[#E7E4DD] space-y-0.5"
              >
                <p className="text-sm font-bold text-[#07162F]">{item.termo}</p>
                <p className="text-xs font-medium text-[#6038E8]">
                  {item.traducao}
                </p>
                {item.nota && (
                  <p className="text-[11px] text-[#667085] italic">{item.nota}</p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Conteúdo Principal */}
      {modo === "pratica" && falaAtual ? (
        <div className="space-y-4">
          {/* Progresso da prática */}
          <div className="space-y-1.5 px-1">
            <div className="flex items-center justify-between text-xs font-semibold text-[#667085]">
              <span>
                Fala {indiceAtual + 1} de {totalFalas} • Papel:{" "}
                <strong className="text-[#07162F]">{papelAtivoObj?.nome}</strong>
              </span>
              <button
                type="button"
                onClick={handleReiniciar}
                className="inline-flex items-center gap-1 text-[#6038E8] hover:underline font-bold"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reiniciar prática</span>
              </button>
            </div>
            <div className="w-full h-2 bg-[#E7E4DD] rounded-full overflow-hidden">
              <div
                className="h-full bg-[#6038E8] rounded-full transition-all duration-300"
                style={{ width: `${Math.round(((indiceAtual + 1) / totalFalas) * 100)}%` }}
              />
            </div>
          </div>

          {/* Histórico anterior resumido */}
          {falasAnteriores.length > 0 && (
            <div className="student-surface-card p-4 space-y-2.5 bg-white/75 max-h-60 overflow-y-auto">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#667085]">
                Contexto anterior da conversa
              </p>
              <div className="space-y-2">
                {falasAnteriores.map((f) => {
                  const ehAluno = f.papelId === papelSelecionadoId;
                  return (
                    <div
                      key={f.id}
                      className={`p-2.5 rounded-xl text-xs sm:text-sm ${
                        ehAluno
                          ? "bg-[#EEE9FF]/60 border border-[#6038E8]/20 text-[#07162F] ml-4"
                          : "bg-[#F8F6F0] border border-[#E7E4DD] text-[#07162F] mr-4"
                      }`}
                    >
                      {f.observacaoCena && (
                        <p className="text-[11px] italic text-[#667085] mb-1">
                          {f.observacaoCena}
                        </p>
                      )}
                      <span className="font-bold text-[11px] uppercase tracking-wider text-[#6038E8] block">
                        {f.papelLabel} {ehAluno ? "(Você)" : ""}
                      </span>
                      <span>{f.texto}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Card do Turno Atual */}
          <div className="student-surface-card p-6 sm:p-8 space-y-5 border-2 border-[#07162F]/10">
            {falaAtual.observacaoCena && (
              <div className="px-3.5 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs font-medium text-amber-900 italic">
                {falaAtual.observacaoCena}
              </div>
            )}

            {isFalaDoAluno ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="px-3 py-1 rounded-full bg-[#6038E8] text-white text-xs font-bold">
                    Sua vez — {falaAtual.papelLabel}
                  </span>
                </div>

                {falaImediataAnterior && (
                  <div className="p-3.5 rounded-2xl bg-[#F8F6F0] border border-[#E7E4DD] text-xs sm:text-sm text-[#475467]">
                    <span className="font-bold text-[#07162F] block text-[11px] uppercase tracking-wider mb-0.5">
                      Última fala ({falaImediataAnterior.papelLabel}):
                    </span>
                    &ldquo;{falaImediataAnterior.texto}&rdquo;
                  </div>
                )}

                {!respostaRevelada ? (
                  <div className="p-6 rounded-2xl bg-[#F8F6F0] border border-dashed border-[#6038E8]/40 text-center space-y-4">
                    <p className="text-sm sm:text-base font-semibold text-[#07162F]">
                      Responda em voz alta em inglês e depois compare com a fala do roteiro.
                    </p>
                    <button
                      type="button"
                      onClick={() => setRespostaRevelada(true)}
                      className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 rounded-2xl bg-[#6038E8] hover:bg-[#4F2AD1] text-white text-sm font-bold shadow-sm transition-colors"
                    >
                      <Eye className="w-4 h-4" aria-hidden="true" />
                      <span>Ver resposta</span>
                    </button>
                  </div>
                ) : (
                  <div className="p-5 rounded-2xl bg-[#EEE9FF]/65 border border-[#6038E8]/30 space-y-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#6038E8] block">
                      Fala sugerida no roteiro ({falaAtual.papelLabel})
                    </span>
                    <p className="text-lg sm:text-xl font-bold text-[#07162F] leading-snug">
                      &ldquo;{falaAtual.texto}&rdquo;
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <span className="inline-flex px-3 py-1 rounded-full bg-[#07162F] text-white text-xs font-bold">
                  Interlocutor — {falaAtual.papelLabel}
                </span>
                <p className="text-lg sm:text-xl font-bold text-[#07162F] leading-snug">
                  &ldquo;{falaAtual.texto}&rdquo;
                </p>
              </div>
            )}

            {/* Término do cenário */}
            {cenarioFinalizado && (
              <div className="p-5 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-3">
                <div className="flex items-center gap-2 text-emerald-900 font-bold text-sm sm:text-base">
                  <Sparkles className="w-5 h-5 text-emerald-600 shrink-0" aria-hidden="true" />
                  <span>Fim do cenário! Você concluiu todas as falas deste diálogo.</span>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  {praticado ? (
                    <span className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold">
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      <span>Cenário marcado como praticado</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={handleMarcarPraticado}
                      disabled={salvandoPratica}
                      className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold shadow-xs transition-colors disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      <span>
                        {salvandoPratica ? "Salvando..." : "Marcar cenário como praticado"}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleReiniciar}
                    className="inline-flex items-center gap-1.5 min-h-[44px] px-4 rounded-xl bg-white border border-emerald-300 text-emerald-900 text-xs font-bold hover:bg-emerald-100/50 transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Praticar novamente</span>
                  </button>
                </div>
              </div>
            )}

            {/* Controles de Navegação */}
            <div className="pt-4 border-t border-[#E7E4DD] flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={handleVoltar}
                disabled={indiceAtual === 0}
                className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-xl border border-[#E7E4DD] bg-white text-xs sm:text-sm font-bold text-[#07162F] hover:border-[#6038E8] disabled:opacity-40 transition-colors"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                <span>Voltar</span>
              </button>

              {!ultimaFala ? (
                <button
                  type="button"
                  onClick={handleAvancar}
                  className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-xl bg-[#07162F] hover:bg-[#0B2146] text-white text-xs sm:text-sm font-bold transition-colors ml-auto"
                >
                  <span>Avançar</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              ) : (
                <Link
                  href="/aluno/conversacao"
                  className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-xl bg-[#07162F] hover:bg-[#0B2146] text-white text-xs sm:text-sm font-bold transition-colors ml-auto"
                >
                  <span>Outros cenários</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>
              )}
            </div>
          </div>
        </div>
      ) : (
        /* Roteiro Completo */
        <div className="student-surface-card p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E7E4DD]">
            <div>
              <h2 className="text-base font-bold text-[#07162F]">
                Diálogo Completo em Inglês
              </h2>
              <p className="text-xs text-[#667085]">
                Consulte todas as falas em ordem identificando cada papel.
              </p>
            </div>
            {!praticado && (
              <button
                type="button"
                onClick={handleMarcarPraticado}
                disabled={salvandoPratica}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
              >
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                <span>{salvandoPratica ? "Salvando..." : "Marcar como praticado"}</span>
              </button>
            )}
          </div>

          <div className="space-y-3">
            {cenario.falas.map((f, idx) => {
              const ehPadraoAluno = f.papelId === cenario.papelPadraoAlunoId;
              return (
                <div key={f.id} className="space-y-1.5">
                  {f.observacaoCena && (
                    <p className="text-xs italic text-[#667085] px-2 py-1 rounded-lg bg-[#F8F6F0] border border-[#E7E4DD] text-center">
                      {f.observacaoCena}
                    </p>
                  )}
                  <div
                    className={`p-4 rounded-2xl border ${
                      ehPadraoAluno
                        ? "bg-[#EEE9FF]/50 border-[#6038E8]/25 sm:ml-8"
                        : "bg-[#F8F6F0] border-[#E7E4DD] sm:mr-8"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-xs font-extrabold uppercase tracking-wider text-[#6038E8]">
                        {f.papelLabel}
                      </span>
                      <span className="text-[11px] font-semibold text-[#667085]">
                        #{idx + 1}
                      </span>
                    </div>
                    <p className="text-sm sm:text-base font-medium text-[#07162F] leading-relaxed">
                      {f.texto}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
