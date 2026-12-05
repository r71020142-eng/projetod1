"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Star, CheckCircle2, ShieldCheck, MessageSquare } from "lucide-react";
import { avaliacaoAulaRepository, AulaPendenteAvaliacao } from "@/data/avaliacaoAulaRepository";
import { StarRatingInput } from "@/components/common/StarRatingInput";

interface CompactAvaliacaoPendenteCardProps {
  alunoId: string;
}

export function CompactAvaliacaoPendenteCard({ alunoId }: CompactAvaliacaoPendenteCardProps) {
  const [pendente, setPendente] = useState<AulaPendenteAvaliacao | null>(null);
  const [loading, setLoading] = useState(true);
  const [nota, setNota] = useState<number>(5);
  const [comentario, setComentario] = useState<string>("");
  const [showComentario, setShowComentario] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const carregarPendencia = useCallback(async () => {
    if (!alunoId) {
      setLoading(false);
      return;
    }

    try {
      const lista = await avaliacaoAulaRepository.listarPendentesParaAluno(alunoId);
      // Pega a primeira que não foi dispensada nesta sessão
      const naoDispensada = lista.find(
        (a) => typeof window !== "undefined" && !sessionStorage.getItem(`mtd_dismissed_avaliacao_${a.aulaId}`)
      );
      setPendente(naoDispensada || null);
    } catch {
      setPendente(null);
    } finally {
      setLoading(false);
    }
  }, [alunoId]);

  useEffect(() => {
    carregarPendencia();

    const handleUpdate = () => carregarPendencia();
    window.addEventListener("mtd_avaliacoes_aulas_updated", handleUpdate);
    return () => window.removeEventListener("mtd_avaliacoes_aulas_updated", handleUpdate);
  }, [carregarPendencia]);

  if (loading || !pendente) return null;

  const handleAvaliarDepois = () => {
    if (typeof window !== "undefined") {
      sessionStorage.setItem(`mtd_dismissed_avaliacao_${pendente.aulaId}`, "true");
    }
    setPendente(null);
  };

  const handleEnviar = async () => {
    if (submitting || !nota || nota < 1 || nota > 5) return;

    setSubmitting(true);
    setError(null);

    try {
      const res = await avaliacaoAulaRepository.avaliarAula({
        aulaId: pendente.aulaId,
        alunoId,
        nota,
        comentario: comentario.trim() || undefined,
      });

      if (!res.success) {
        setError(res.error || "Erro ao salvar avaliação.");
        return;
      }

      setSuccess(true);
      setTimeout(() => {
        setPendente(null);
      }, 1500);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erro ao enviar.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="rounded-3xl border border-amber-200/80 bg-gradient-to-br from-amber-50/90 via-orange-50/50 to-white p-4 sm:p-5 shadow-sm transition-all animate-in fade-in duration-200">
      {success ? (
        <div className="flex items-center gap-3 py-2 text-emerald-800">
          <CheckCircle2 className="h-6 w-6 text-emerald-600 shrink-0" />
          <div>
            <p className="text-sm font-black">Obrigado pelo seu feedback!</p>
            <p className="text-xs text-emerald-700">Sua avaliação ajuda a aprimorar nossas aulas.</p>
          </div>
        </div>
      ) : (
        <div className="space-y-3.5">
          {/* Header do Card */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-2.5 border-b border-amber-100">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-500 text-white shadow-sm shadow-amber-500/30">
                <Star className="h-4 w-4 fill-white" />
              </div>
              <div>
                <h3 className="text-sm font-black text-slate-900 tracking-tight">
                  Como foi sua aula?
                </h3>
                <p className="text-xs text-slate-600 line-clamp-1">
                  <span className="font-semibold text-slate-800">{pendente.titulo}</span>
                  {pendente.professorNome && ` • Prof. ${pendente.professorNome}`}
                  {pendente.data && ` • ${pendente.data}${pendente.horario ? " às " + pendente.horario : ""}`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 self-start sm:self-auto text-[11px] font-semibold text-indigo-700 bg-indigo-50/80 px-2.5 py-1 rounded-full border border-indigo-100">
              <ShieldCheck className="h-3.5 w-3.5 text-indigo-600 shrink-0" />
              <span>Anônimo para o professor</span>
            </div>
          </div>

          {error && (
            <div className="rounded-xl bg-rose-50 p-2.5 text-xs text-rose-800 border border-rose-200">
              {error}
            </div>
          )}

          {/* Seletor de Estrelas */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <StarRatingInput
                value={nota}
                onChange={setNota}
                disabled={submitting}
                size="md"
                label="Nota da aula concluída"
              />
            </div>

            {!showComentario && (
              <button
                type="button"
                onClick={() => setShowComentario(true)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-amber-800 transition-colors self-start sm:self-center"
              >
                <MessageSquare className="h-3.5 w-3.5 text-slate-400" />
                <span>Adicionar comentário</span>
              </button>
            )}
          </div>

          {/* Campo de Comentário Opcional */}
          {showComentario && (
            <div className="animate-in fade-in duration-150">
              <textarea
                rows={2}
                value={comentario}
                onChange={(e) => setComentario(e.target.value)}
                disabled={submitting}
                placeholder="Comentário opcional sobre a aula..."
                className="w-full rounded-2xl border border-amber-200/80 bg-white p-2.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
              />
            </div>
          )}

          {/* Ações: Enviar avaliação e Avaliar depois */}
          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleAvaliarDepois}
              disabled={submitting}
              className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-slate-600 hover:bg-amber-100/60 transition-colors"
            >
              Avaliar depois
            </button>

            <button
              type="button"
              onClick={handleEnviar}
              disabled={submitting || nota < 1}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-amber-500 hover:bg-amber-600 shadow-sm shadow-amber-500/30 transition-all active:scale-95 disabled:opacity-50"
            >
              {submitting ? (
                <span>Enviando...</span>
              ) : (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Enviar avaliação</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
