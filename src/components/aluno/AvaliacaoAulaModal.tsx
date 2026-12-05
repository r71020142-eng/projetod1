"use client";

import React, { useState, useEffect } from "react";
import { X, Star, CheckCircle2, ShieldCheck, AlertCircle } from "lucide-react";
import { Aula, Professor, AvaliacaoAula } from "@/types";
import { avaliacaoAulaRepository } from "@/data/avaliacaoAulaRepository";
import { StarRatingInput } from "@/components/common/StarRatingInput";
import { useLanguage } from "@/lib/i18n/LanguageContext";

interface AvaliacaoAulaModalProps {
  isOpen: boolean;
  aula: Aula | null;
  alunoId: string;
  professor?: Professor | null;
  avaliacaoExistente?: AvaliacaoAula | null;
  onClose: () => void;
  onSuccess: (avaliacao: AvaliacaoAula) => void;
}

export function AvaliacaoAulaModal({
  isOpen,
  aula,
  alunoId,
  professor,
  avaliacaoExistente,
  onClose,
  onSuccess,
}: AvaliacaoAulaModalProps) {
  const { formatDateTime } = useLanguage();

  const [nota, setNota] = useState<number>(5);
  const [comentario, setComentario] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isReadOnly = Boolean(avaliacaoExistente);

  useEffect(() => {
    if (isOpen) {
      setError(null);
      setIsSubmitting(false);
      if (avaliacaoExistente) {
        setNota(avaliacaoExistente.nota || Math.max(1, Math.min(5, Math.round(avaliacaoExistente.notaAula / 2))));
        setComentario(avaliacaoExistente.comentario || avaliacaoExistente.opiniaoAula || "");
      } else {
        setNota(5);
        setComentario("");
      }
    }
  }, [isOpen, avaliacaoExistente]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSubmitting) {
        onClose();
      }
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, isSubmitting, onClose]);

  if (!isOpen || !aula) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly || isSubmitting) return;

    if (!nota || nota < 1 || nota > 5) {
      setError("Selecione uma nota de 1 a 5 estrelas para avaliar a aula.");
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const res = await avaliacaoAulaRepository.avaliarAula({
        aulaId: aula.id,
        alunoId,
        nota,
        comentario: comentario.trim() || undefined,
      });

      if (!res.success || !res.data) {
        setError(res.error || "Não foi possível registrar a avaliação.");
        return;
      }

      onSuccess(res.data);
      onClose();
    } catch (err: unknown) {
      console.error("Erro ao salvar avaliação da aula:", err);
      setError(err instanceof Error ? err.message : "Erro inesperado ao salvar avaliação.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      onClick={() => !isSubmitting && onClose()}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4 overflow-y-auto animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-avaliacao-title"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-lg rounded-t-3xl sm:rounded-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] sm:p-6 shadow-2xl border border-slate-200 animate-in slide-in-from-bottom-4 sm:zoom-in-95 duration-200 max-h-[92dvh] overflow-y-auto"
      >
        <div className="w-10 h-1.5 rounded-full bg-slate-300 mx-auto mb-3 sm:hidden" aria-hidden="true" />
        {/* Header */}
        <div className="flex items-start justify-between pb-4 border-b border-slate-100">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <div className="rounded-xl bg-amber-100 p-2 text-amber-700">
                <Star className="h-5 w-5 fill-amber-500 text-amber-600" />
              </div>
              <div>
                <h2
                  id="modal-avaliacao-title"
                  className="text-base sm:text-lg font-black text-slate-900 tracking-tight"
                >
                  {isReadOnly ? "Sua Avaliação da Aula" : "Como foi sua aula?"}
                </h2>
                <p className="text-xs text-slate-500">
                  {isReadOnly
                    ? "Confira os detalhes da avaliação já registrada."
                    : "Compartilhe sua percepção sobre a aula com uma nota de 1 a 5 estrelas."}
                </p>
              </div>
            </div>

            {/* Context Details */}
            <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <span className="font-bold text-slate-900">{aula.titulo}</span>
              <span>•</span>
              <span>{formatDateTime(aula.data, aula.horario)}</span>
              {professor && (
                <>
                  <span>•</span>
                  <span>Prof. {professor.nomeCompleto}</span>
                </>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors"
            aria-label="Fechar modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="mt-4 flex items-start gap-2 rounded-xl bg-rose-50 p-3 border border-rose-200 text-xs text-rose-800">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-5">
          {/* SEÇÃO DA NOTA DE 1 A 5 ESTRELAS */}
          <div className="rounded-2xl border border-slate-200/80 bg-slate-50/50 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-900">
                {isReadOnly ? "Sua Nota Enviada" : "Sua Avaliação (1 a 5 estrelas)"}
              </span>
              <span className="text-sm font-black text-amber-600">{nota} de 5</span>
            </div>

            <StarRatingInput
              value={nota}
              onChange={setNota}
              disabled={isReadOnly || isSubmitting}
              size="lg"
              label="Avaliação da aula de 1 a 5 estrelas"
            />
          </div>

          {/* COMENTÁRIO OPCIONAL */}
          <div className="space-y-1.5">
            <label
              htmlFor="comentario-avaliacao"
              className="block text-xs font-bold text-slate-700"
            >
              Comentário {isReadOnly ? "registrado" : "opcional"}
            </label>
            <textarea
              id="comentario-avaliacao"
              rows={3}
              value={comentario}
              onChange={(e) => setComentario(e.target.value)}
              disabled={isReadOnly || isSubmitting}
              placeholder={
                isReadOnly
                  ? "Nenhum comentário enviado."
                  : "Conte como foi a aula, o que achou do conteúdo ou sugira melhorias..."
              }
              className="w-full rounded-2xl border border-slate-200 p-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500 disabled:bg-slate-50 disabled:text-slate-600"
            />
          </div>

          {/* AVISO DE PRIVACIDADE OBRIGATÓRIO */}
          <div className="flex items-start gap-2.5 rounded-2xl bg-indigo-50/80 p-3.5 border border-indigo-100 text-xs text-indigo-900">
            <ShieldCheck className="h-4 w-4 text-indigo-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-indigo-950">Garantia de Privacidade</p>
              <p className="text-indigo-800 mt-0.5 leading-relaxed">
                Seu feedback será identificado para a coordenação pedagógica e apresentado de forma <strong>100% anônima</strong> ao professor.
              </p>
            </div>
          </div>

          {/* AÇÕES */}
          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors"
            >
              {isReadOnly ? "Fechar" : "Cancelar"}
            </button>

            {!isReadOnly && (
              <button
                type="submit"
                disabled={isSubmitting || nota < 1}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-amber-500 hover:bg-amber-600 shadow-md shadow-amber-500/20 transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSubmitting ? (
                  <span>Enviando...</span>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Enviar avaliação</span>
                  </>
                )}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
