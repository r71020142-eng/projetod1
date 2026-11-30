"use client";

import React, { useState, useEffect } from "react";
import { X, Video, AlertTriangle } from "lucide-react";

interface ProfessorZoomModalProps {
  isOpen: boolean;
  aulaId: string | null;
  currentZoomUrl?: string | null;
  turmaNome?: string;
  onClose: () => void;
  onSuccess: () => void;
}

export function ProfessorZoomModal({
  isOpen,
  aulaId,
  currentZoomUrl,
  turmaNome,
  onClose,
  onSuccess,
}: ProfessorZoomModalProps) {
  const [zoomUrl, setZoomUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setZoomUrl(currentZoomUrl || "");
      setError(null);
    }
  }, [isOpen, currentZoomUrl]);

  if (!isOpen || !aulaId) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmed = zoomUrl.trim();
    if (trimmed) {
      if (!trimmed.startsWith("https://")) {
        setError("O link da reunião deve começar com https://");
        return;
      }
      try {
        const parsed = new URL(trimmed);
        if (!parsed.hostname.toLowerCase().endsWith("zoom.us")) {
          setError("O link da reunião deve ser do domínio oficial do Zoom (*.zoom.us)");
          return;
        }
      } catch {
        setError("URL do Zoom inválida");
        return;
      }
    }

    setLoading(true);
    try {
      const res = await fetch("/api/professor/agenda", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          aulaId,
          linkZoom: trimmed || null,
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Falha ao salvar link");
        return;
      }

      onSuccess();
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erro inesperado");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-zoom-title"
    >
      <div className="relative w-full max-w-md rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/50">
          <div className="flex items-center gap-2">
            <Video className="w-5 h-5 text-indigo-600" aria-hidden="true" />
            <h2 id="modal-zoom-title" className="text-base font-bold text-slate-800">
              Link da Sala Zoom
            </h2>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-600 transition-colors"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {turmaNome && (
            <p className="text-xs text-slate-500 font-medium">
              Turma: <span className="text-slate-800 font-semibold">{turmaNome}</span>
            </p>
          )}

          {error && (
            <div
              className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium flex items-center gap-2"
              role="alert"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label htmlFor="zoom-input" className="block text-xs font-bold text-slate-700 mb-1">
              URL da Reunião Zoom
            </label>
            <input
              id="zoom-input"
              type="url"
              value={zoomUrl}
              onChange={(e) => setZoomUrl(e.target.value)}
              placeholder="https://zoom.us/j/123456789"
              className="w-full rounded-xl border border-slate-300 p-2.5 text-xs text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
              autoFocus
            />
            <p className="text-[11px] text-slate-400 mt-1">
              Insira o link oficial do Zoom (https://*.zoom.us/...) ou deixe em branco para remover.
            </p>
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold shadow-xs transition-colors flex items-center gap-2"
            >
              {loading && <span className="h-3 w-3 animate-spin rounded-full border-2 border-white border-t-transparent" />}
              <span>{loading ? "Salvando..." : "Salvar Link"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
