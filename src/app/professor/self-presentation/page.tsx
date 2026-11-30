"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Video,
  ExternalLink,
  Lock,
  X,
} from "lucide-react";
import { useProfessorIdentity } from "../ProfessorLayoutClient";
import { getBrowserSupabaseClient } from "@/lib/supabase/client";

interface AvaliacaoData {
  pronuncia: number;
  fluencia: number;
  gramatica: number;
  parecer: string | null;
  dataAvaliacao: string;
  professorAvaliador: string;
}

interface ReenvioData {
  motivo: string;
  dataSolicitacao: string;
  professor: string;
}

interface RawSelfPresentation {
  id: string;
  aluno_id: string;
  aluno_nome?: string;
  titulo?: string;
  idioma_avaliado?: string;
  link_video: string | null;
  data_gravacao: string | null;
  status?: string;
  professor_avaliador_id: string | null;
  professor_avaliador_nome: string | null;
  avaliacao: AvaliacaoData | null;
  solicitacao_reenvio: ReenvioData | null;
  created_at: string;
}

interface SelfPresentationDocente {
  id: string;
  alunoId: string;
  alunoNome: string;
  titulo: string;
  idiomaAvaliado: string;
  linkVideo: string | null;
  dataGravacao: string | null;
  status: string;
  professorAvaliadorId: string | null;
  professorAvaliadorNome: string | null;
  avaliacao: AvaliacaoData | null;
  solicitacaoReenvio: ReenvioData | null;
  created_at: string;
}

export default function ProfessorSelfPresentationPage() {
  const identity = useProfessorIdentity();
  const [loading, setLoading] = useState(true);
  const [apresentacoes, setApresentacoes] = useState<SelfPresentationDocente[]>([]);

  // Modal de Avaliação
  const [modalItem, setModalItem] = useState<SelfPresentationDocente | null>(null);
  const [parecer, setParecer] = useState("");
  const [notaPronuncia, setNotaPronuncia] = useState("5");
  const [notaFluencia, setNotaFluencia] = useState("5");
  const [notaGramatica, setNotaGramatica] = useState("5");
  const [resultado, setResultado] = useState<"aprovado" | "reenvio_solicitado">("aprovado");
  const [motivoReenvio, setMotivoReenvio] = useState("");
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const carregarApresentacoes = useCallback(async () => {
    if (!identity?.professorId) {
      setLoading(false);
      return;
    }

    const supabase = getBrowserSupabaseClient();
    if (!supabase) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);

      // Consulta protegida por RLS (sp_professor_select)
      const { data, error } = await supabase
        .from("self_presentations")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) {
        console.error("[Professor Self Presentation] Erro ao carregar:", error);
      }

      const rawItems = (data || []) as unknown as RawSelfPresentation[];
      const formatadas: SelfPresentationDocente[] = rawItems.map((sp) => ({
        id: sp.id,
        alunoId: sp.aluno_id,
        alunoNome: sp.aluno_nome || "Aluno",
        titulo: sp.titulo || "Apresentação Pessoal",
        idiomaAvaliado: sp.idioma_avaliado || "Inglês",
        linkVideo: sp.link_video,
        dataGravacao: sp.data_gravacao,
        status: sp.status || "enviada",
        professorAvaliadorId: sp.professor_avaliador_id,
        professorAvaliadorNome: sp.professor_avaliador_nome,
        avaliacao: sp.avaliacao,
        solicitacaoReenvio: sp.solicitacao_reenvio,
        created_at: sp.created_at,
      }));

      setApresentacoes(formatadas);
    } catch (err) {
      console.error("[Professor Self Presentation] Erro geral:", err);
    } finally {
      setLoading(false);
    }
  }, [identity?.professorId]);

  useEffect(() => {
    carregarApresentacoes();
  }, [carregarApresentacoes]);

  const handleAssumir = async (spId: string) => {
    const supabase = getBrowserSupabaseClient();
    if (!supabase || !identity?.professorId) return;

    try {
      const { error } = await supabase
        .from("self_presentations")
        .update({
          professor_avaliador_id: identity.professorId,
          professor_avaliador_nome: identity.nomeCompleto,
          status: "em_avaliacao",
          updated_at: new Date().toISOString(),
        })
        .eq("id", spId)
        .is("professor_avaliador_id", null);

      if (error) {
        alert(error.message);
        return;
      }

      await carregarApresentacoes();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Erro ao assumir avaliação");
    }
  };

  const handleSalvarAvaliacao = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalItem || !identity?.professorId) return;
    setModalError(null);

    setSaving(true);
    try {
      const supabase = getBrowserSupabaseClient();
      if (!supabase) throw new Error("Cliente Supabase indisponível");

      const agora = new Date().toISOString();
      const payload: Record<string, unknown> = {
        professor_avaliador_id: identity.professorId,
        professor_avaliador_nome: identity.nomeCompleto,
        updated_at: agora,
      };

      if (resultado === "reenvio_solicitado") {
        if (!motivoReenvio.trim()) {
          setModalError("Informe os pontos que o aluno precisa regravar.");
          setSaving(false);
          return;
        }
        payload.status = "reenvio_solicitado";
        payload.solicitacao_reenvio = {
          motivo: motivoReenvio.trim(),
          dataSolicitacao: agora,
          professor: identity.nomeCompleto,
        };
      } else {
        payload.status = "aprovado";
        payload.avaliacao = {
          pronuncia: Number(notaPronuncia),
          fluencia: Number(notaFluencia),
          gramatica: Number(notaGramatica),
          parecer: parecer.trim() || null,
          dataAvaliacao: agora,
          professorAvaliador: identity.nomeCompleto,
        };
      }

      const { error } = await supabase
        .from("self_presentations")
        .update(payload)
        .eq("id", modalItem.id);

      if (error) {
        setModalError(error.message);
        setSaving(false);
        return;
      }

      setModalItem(null);
      setParecer("");
      setMotivoReenvio("");
      await carregarApresentacoes();
    } catch (err: unknown) {
      setModalError(err instanceof Error ? err.message : "Erro inesperado");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
          Self Presentations dos Alunos
        </h1>
        <p className="text-xs sm:text-sm text-slate-500">
          Avalie as apresentações em vídeo dos seus alunos para destravamento do método e certificação.
        </p>
      </div>

      {/* Lista de Apresentações */}
      {loading ? (
        <div className="flex flex-col items-center justify-center min-h-[300px] gap-2">
          <div className="h-7 w-7 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
          <p className="text-xs text-slate-500">Carregando apresentações...</p>
        </div>
      ) : apresentacoes.length > 0 ? (
        <div className="space-y-4">
          {apresentacoes.map((sp) => {
            const isAssumidoPorOutro =
              sp.professorAvaliadorId && sp.professorAvaliadorId !== identity?.professorId;
            const isAssumidoPorMim = sp.professorAvaliadorId === identity?.professorId;
            const isPendente = sp.status === "enviada" || sp.status === "em_avaliacao";

            return (
              <div
                key={sp.id}
                className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-slate-900 text-sm">{sp.alunoNome}</span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full uppercase bg-indigo-50 text-indigo-700">
                      {sp.idiomaAvaliado}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                        sp.status === "aprovado"
                          ? "bg-emerald-100 text-emerald-800"
                          : sp.status === "reenvio_solicitado"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-blue-100 text-blue-800"
                      }`}
                    >
                      {sp.status}
                    </span>
                  </div>

                  <h3 className="text-xs font-semibold text-slate-700">{sp.titulo}</h3>

                  <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-3">
                    <span>
                      Enviado em: {new Date(sp.created_at).toLocaleDateString("pt-BR")}
                    </span>
                    {sp.professorAvaliadorNome && (
                      <span className="font-medium text-slate-700">
                        Avaliador: {sp.professorAvaliadorNome} {isAssumidoPorMim ? "(Você)" : ""}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  {sp.linkVideo && (
                    <a
                      href={sp.linkVideo}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700 hover:text-indigo-600 text-xs font-semibold transition-colors"
                    >
                      <Video className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Ver Vídeo</span>
                    </a>
                  )}

                  {isAssumidoPorOutro ? (
                    <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 text-slate-500 text-xs font-medium">
                      <Lock className="w-3.5 h-3.5" />
                      <span>Assumido por outro docente</span>
                    </div>
                  ) : !sp.professorAvaliadorId && isPendente ? (
                    <button
                      onClick={() => handleAssumir(sp.id)}
                      className="px-4 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold transition-colors"
                    >
                      Assumir Avaliação
                    </button>
                  ) : (
                    <button
                      onClick={() => {
                        setModalItem(sp);
                        setParecer(sp.avaliacao?.parecer || "");
                        setResultado("aprovado");
                        setMotivoReenvio(sp.solicitacaoReenvio?.motivo || "");
                      }}
                      className="px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs transition-colors"
                    >
                      {sp.status === "aprovado" ? "Ver Parecer" : "Avaliar Vídeo"}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white rounded-2xl p-12 text-center border border-slate-200">
          <Video className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <h3 className="text-sm font-bold text-slate-800">Nenhuma Self Presentation pendente</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
            Quando seus alunos gravarem vídeos de apresentação pessoal, eles serão listados aqui.
          </p>
        </div>
      )}

      {/* Modal de Avaliação de Self Presentation */}
      {modalItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="relative w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/50">
              <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                <Video className="w-5 h-5 text-indigo-600" />
                Avaliar Self Presentation
              </h2>
              <button
                onClick={() => setModalItem(null)}
                className="p-1 text-slate-400 hover:bg-slate-200 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSalvarAvaliacao} className="p-6 overflow-y-auto space-y-4 text-xs">
              {modalError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 font-medium">
                  {modalError}
                </div>
              )}

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                <p className="font-bold text-slate-800">{modalItem.alunoNome}</p>
                <p className="text-slate-500">Vídeo: {modalItem.titulo}</p>
                {modalItem.linkVideo && (
                  <a
                    href={modalItem.linkVideo}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-indigo-600 font-semibold hover:underline mt-1"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Abrir link da gravação</span>
                  </a>
                )}
              </div>

              {/* Decisão */}
              <div>
                <label className="block font-bold text-slate-700 mb-1">Decisão Pedagógica</label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setResultado("aprovado")}
                    className={`p-2.5 rounded-xl border text-xs font-semibold transition-all ${
                      resultado === "aprovado"
                        ? "border-emerald-600 bg-emerald-50 text-emerald-800"
                        : "border-slate-200 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    Aprovar Apresentação
                  </button>
                  <button
                    type="button"
                    onClick={() => setResultado("reenvio_solicitado")}
                    className={`p-2.5 rounded-xl border text-xs font-semibold transition-all ${
                      resultado === "reenvio_solicitado"
                        ? "border-amber-600 bg-amber-50 text-amber-800"
                        : "border-slate-200 text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    Solicitar Reenvio
                  </button>
                </div>
              </div>

              {resultado === "aprovado" ? (
                <>
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Pronúncia (1-5)</label>
                      <select
                        value={notaPronuncia}
                        onChange={(e) => setNotaPronuncia(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 p-2 text-xs text-slate-800"
                      >
                        {[5, 4, 3, 2, 1].map((n) => (
                          <option key={n} value={n}>{n} estrelas</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Fluência (1-5)</label>
                      <select
                        value={notaFluencia}
                        onChange={(e) => setNotaFluencia(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 p-2 text-xs text-slate-800"
                      >
                        {[5, 4, 3, 2, 1].map((n) => (
                          <option key={n} value={n}>{n} estrelas</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Gramática (1-5)</label>
                      <select
                        value={notaGramatica}
                        onChange={(e) => setNotaGramatica(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 p-2 text-xs text-slate-800"
                      >
                        {[5, 4, 3, 2, 1].map((n) => (
                          <option key={n} value={n}>{n} estrelas</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Parecer Pedagógico</label>
                    <textarea
                      rows={3}
                      value={parecer}
                      onChange={(e) => setParecer(e.target.value)}
                      placeholder="Destaque a clareza, ritmo, postura e vocabulário demonstrados..."
                      className="w-full rounded-xl border border-slate-300 p-2.5 text-xs text-slate-800"
                    />
                  </div>
                </>
              ) : (
                <div>
                  <label className="block font-bold text-amber-800 mb-1">
                    Motivo da Solicitação de Reenvio *
                  </label>
                  <textarea
                    rows={3}
                    value={motivoReenvio}
                    onChange={(e) => setMotivoReenvio(e.target.value)}
                    placeholder="Instrua o aluno sobre o que precisa ser ajustado na gravação..."
                    className="w-full rounded-xl border border-amber-300 p-2.5 text-xs text-slate-800 bg-amber-50/20"
                    required
                  />
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setModalItem(null)}
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs disabled:opacity-50"
                >
                  {saving ? "Salvando..." : "Registrar Avaliação"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
