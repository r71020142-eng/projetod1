"use client";

import React, { useState, useEffect } from "react";
import {
  X,
  Calendar,
  Video,
  AlertTriangle,
} from "lucide-react";

interface ConflitoItem {
  aula_id: string;
  turma_nome: string;
  inicio_em: string;
  fim_em: string;
  aluno_nome?: string;
}

interface TurmaSelectOption {
  id: string;
  nome: string;
  modalidade?: string;
  nivel?: string;
}

interface ProfessorAgendarAulaModalProps {
  isOpen: boolean;
  professorId?: string;
  turmas: TurmaSelectOption[];
  onClose: () => void;
  onSuccess: () => void;
}

export function ProfessorAgendarAulaModal({
  isOpen,
  turmas,
  onClose,
  onSuccess,
}: ProfessorAgendarAulaModalProps) {
  const [turmaId, setTurmaId] = useState("");
  const [titulo, setTitulo] = useState("");
  const [data, setData] = useState("");
  const [horario, setHorario] = useState("09:00");
  const [duracaoMinutos, setDuracaoMinutos] = useState(50);
  const [tipo, setTipo] = useState("regular");
  const [linkZoom, setLinkZoom] = useState("");
  const [observacoes, setObservacoes] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Conflito State
  const [conflitoDetectado, setConflitoDetectado] = useState(false);
  const [conflitosInfo, setConflitosInfo] = useState<{
    professor: ConflitoItem[];
    alunos: ConflitoItem[];
    mensagem: string;
  } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setError(null);
      setConflitoDetectado(false);
      setConflitosInfo(null);
      if (turmas.length > 0 && !turmaId) {
        setTurmaId(turmas[0].id);
        setTitulo(`Aula - ${turmas[0].nome}`);
      }
      if (!data) {
        const hoje = new Date().toISOString().split("T")[0];
        setData(hoje);
      }
    }
  }, [isOpen, turmas, turmaId, data]);

  const handleTurmaChange = (selectedId: string) => {
    setTurmaId(selectedId);
    const t = turmas.find((item) => item.id === selectedId);
    if (t) {
      setTitulo(`Aula - ${t.nome}`);
    }
  };

  const handleSubmit = async (confirmarConflito: boolean = false) => {
    setError(null);
    setLoading(true);

    try {
      // Validação Zoom se fornecido
      if (linkZoom.trim()) {
        const trimmed = linkZoom.trim();
        if (!trimmed.startsWith("https://")) {
          setError("O link do Zoom deve iniciar com https://");
          setLoading(false);
          return;
        }
        try {
          const parsed = new URL(trimmed);
          if (!parsed.hostname.toLowerCase().endsWith("zoom.us")) {
            setError("O link da reunião deve ser do domínio oficial do Zoom (*.zoom.us)");
            setLoading(false);
            return;
          }
        } catch {
          setError("URL do Zoom inválida.");
          setLoading(false);
          return;
        }
      }

      const res = await fetch("/api/professor/agenda", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          turmaId,
          titulo,
          data,
          horario,
          duracaoMinutos,
          linkZoom: linkZoom.trim() || null,
          observacoes: observacoes.trim() || null,
          tipo,
          confirmarConflito,
        }),
      });

      const json = await res.json();

      if (res.status === 409 && json.temConflito) {
        // Conflito detectado pelo backend!
        setConflitoDetectado(true);
        setConflitosInfo({
          professor: json.conflitosProfessor || [],
          alunos: json.conflitosAlunos || [],
          mensagem: json.message || "Conflito de horário detectado no sistema.",
        });
        setLoading(false);
        return;
      }

      if (!res.ok) {
        setError(json.error || "Falha ao agendar aula");
        setLoading(false);
        return;
      }

      // Sucesso!
      onSuccess();
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erro inesperado ao agendar aula.");
    } finally {
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-agendar-aula-title"
    >
      <div className="relative w-full max-w-xl rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/50">
          <div className="flex items-center gap-2">
            <Calendar className="w-5 h-5 text-indigo-600" aria-hidden="true" />
            <h2 id="modal-agendar-aula-title" className="text-base font-bold text-slate-800">
              Agendar Nova Aula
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

        {/* Content Body */}
        <div className="p-6 overflow-y-auto space-y-4 text-sm text-slate-700">
          {error && (
            <div
              className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-medium flex items-center gap-2"
              role="alert"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {/* Aviso Visual de Conflito de Horário */}
          {conflitoDetectado && conflitosInfo && (
            <div
              className="p-4 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 space-y-3"
              role="alert"
              aria-live="assertive"
            >
              <div className="flex items-center gap-2 font-bold text-amber-800">
                <AlertTriangle className="w-5 h-5 text-amber-600" aria-hidden="true" />
                <span>Aviso de Conflito de Horário</span>
              </div>
              <p className="text-xs text-amber-900 leading-relaxed">
                {conflitosInfo.mensagem}
              </p>

              {conflitosInfo.professor.length > 0 && (
                <div className="text-xs space-y-1 bg-white/70 p-2.5 rounded-lg border border-amber-200">
                  <span className="font-semibold text-amber-950">Conflito do Docente:</span>
                  {conflitosInfo.professor.map((c, i) => (
                    <p key={i} className="text-slate-700">
                      • Turma &quot;{c.turma_nome}&quot; das{" "}
                      {new Date(c.inicio_em).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })} às{" "}
                      {new Date(c.fim_em).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
                    </p>
                  ))}
                </div>
              )}

              {conflitosInfo.alunos.length > 0 && (
                <div className="text-xs space-y-1 bg-white/70 p-2.5 rounded-lg border border-amber-200">
                  <span className="font-semibold text-amber-950">Conflito de Alunos:</span>
                  {conflitosInfo.alunos.map((c, i) => (
                    <p key={i} className="text-slate-700">
                      • Aluno {c.aluno_nome} na turma &quot;{c.turma_nome}&quot;
                    </p>
                  ))}
                </div>
              )}

              <p className="text-[11px] text-amber-800 font-medium italic">
                Você pode cancelar este agendamento ou optar por &quot;Agendar mesmo assim&quot; com registro formal de auditoria.
              </p>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setConflitoDetectado(false)}
                  className="px-3.5 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition-colors"
                >
                  Modificar Horário
                </button>
                <button
                  type="button"
                  onClick={() => handleSubmit(true)}
                  disabled={loading}
                  className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shadow-xs transition-colors"
                >
                  {loading ? "Confirmando..." : "Agendar Mesmo Assim"}
                </button>
              </div>
            </div>
          )}

          {!conflitoDetectado && (
            <>
              {/* Turma */}
              <div>
                <label htmlFor="select-turma" className="block text-xs font-bold text-slate-700 mb-1">
                  Selecione sua Turma *
                </label>
                <select
                  id="select-turma"
                  value={turmaId}
                  onChange={(e) => handleTurmaChange(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 p-2.5 text-xs text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                >
                  {turmas.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nome} ({t.modalidade === "individual" ? "Individual" : "Grupo"} • {t.nivel})
                    </option>
                  ))}
                </select>
              </div>

              {/* Título */}
              <div>
                <label htmlFor="input-titulo" className="block text-xs font-bold text-slate-700 mb-1">
                  Título da Aula *
                </label>
                <input
                  id="input-titulo"
                  type="text"
                  value={titulo}
                  onChange={(e) => setTitulo(e.target.value)}
                  placeholder="Ex: Business Presentation Practice"
                  className="w-full rounded-xl border border-slate-300 p-2.5 text-xs text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                  required
                />
              </div>

              {/* Data, Horário e Duração */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="input-data" className="block text-xs font-bold text-slate-700 mb-1">
                    Data *
                  </label>
                  <input
                    id="input-data"
                    type="date"
                    value={data}
                    onChange={(e) => setData(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 p-2 text-xs text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="input-horario" className="block text-xs font-bold text-slate-700 mb-1">
                    Horário *
                  </label>
                  <input
                    id="input-horario"
                    type="time"
                    value={horario}
                    onChange={(e) => setHorario(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 p-2 text-xs text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                    required
                  />
                </div>
                <div>
                  <label htmlFor="input-duracao" className="block text-xs font-bold text-slate-700 mb-1">
                    Duração
                  </label>
                  <select
                    id="input-duracao"
                    value={duracaoMinutos}
                    onChange={(e) => setDuracaoMinutos(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-300 p-2 text-xs text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value={30}>30 minutos</option>
                    <option value={45}>45 minutos</option>
                    <option value={50}>50 minutos (Padrão)</option>
                    <option value={60}>60 minutos</option>
                    <option value={90}>90 minutos</option>
                  </select>
                </div>
              </div>

              {/* Tipo de Aula */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Tipo da Aula
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setTipo("regular")}
                    className={`p-2.5 rounded-xl border text-xs font-semibold transition-all ${
                      tipo === "regular"
                        ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                        : "border-slate-200 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    Regular
                  </button>
                  <button
                    type="button"
                    onClick={() => setTipo("reposicao")}
                    className={`p-2.5 rounded-xl border text-xs font-semibold transition-all ${
                      tipo === "reposicao"
                        ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                        : "border-slate-200 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    Reposição
                  </button>
                </div>
              </div>

              {/* Link Zoom */}
              <div>
                <label htmlFor="input-zoom" className="block text-xs font-bold text-slate-700 mb-1">
                  Link da Sala Zoom (Opcional)
                </label>
                <div className="relative">
                  <Video className="w-4 h-4 text-slate-400 absolute left-3 top-3" aria-hidden="true" />
                  <input
                    id="input-zoom"
                    type="url"
                    value={linkZoom}
                    onChange={(e) => setLinkZoom(e.target.value)}
                    placeholder="https://zoom.us/j/123456789"
                    className="w-full rounded-xl border border-slate-300 pl-9 p-2.5 text-xs text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <p className="text-[11px] text-slate-400 mt-1">
                  O link deve começar com https:// e pertencer ao domínio zoom.us.
                </p>
              </div>

              {/* Observações */}
              <div>
                <label htmlFor="textarea-obs" className="block text-xs font-bold text-slate-700 mb-1">
                  Observações Pedagógicas (Opcional)
                </label>
                <textarea
                  id="textarea-obs"
                  rows={2}
                  value={observacoes}
                  onChange={(e) => setObservacoes(e.target.value)}
                  placeholder="Orientações e tópicos que serão abordados..."
                  className="w-full rounded-xl border border-slate-300 p-2.5 text-xs text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </>
          )}
        </div>

        {/* Footer Actions */}
        {!conflitoDetectado && (
          <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-slate-100 bg-slate-50/50">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-200 transition-colors"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => handleSubmit(false)}
              disabled={loading || !titulo || !data || !horario || !turmaId}
              className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold shadow-xs transition-colors flex items-center gap-2"
            >
              {loading && <span className="h-3 w-3 animate-spin rounded-full border-2 border-white border-t-transparent" />}
              <span>{loading ? "Validando..." : "Confirmar Agendamento"}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
