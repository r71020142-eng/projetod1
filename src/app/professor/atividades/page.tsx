"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  CheckSquare,
  Plus,
  FileCheck,
  X,
  ExternalLink,
} from "lucide-react";
import { useProfessorIdentity } from "../ProfessorLayoutClient";
import { getBrowserSupabaseClient } from "@/lib/supabase/client";

interface AtividadeDbRow {
  id: string;
  titulo: string;
  instrucoes: string | null;
  tipo: string | null;
  status: string | null;
  destino_tipo: string | null;
  destino_id: string;
  prazo_entrega: string | null;
  pontuacao_maxima: number | null;
  created_at: string;
}

interface EntregaDbRow {
  id: string;
  atividade_id: string;
  aluno_id: string;
  status: string;
  entregue_em: string;
  resposta_texto: string | null;
  resposta_link: string | null;
  pontuacao: number | null;
  feedback: string | null;
  motivo_reenvio: string | null;
  alunos: { id: string; nome_completo: string } | null;
}

interface AtividadeDocente {
  id: string;
  titulo: string;
  instrucoes: string;
  tipo: string;
  status: string;
  destinoTipo: string;
  destinoId: string;
  prazoEntrega: string | null;
  pontuacaoMaxima: number | null;
  created_at: string;
}

interface EntregaDocente {
  id: string;
  atividadeId: string;
  atividadeTitulo: string;
  alunoId: string;
  alunoNome: string;
  status: string;
  entregueEm: string;
  respostaTexto: string | null;
  respostaLink: string | null;
  pontuacao: number | null;
  feedback: string | null;
  motivoReenvio: string | null;
}

export default function ProfessorAtividadesPage() {
  const identity = useProfessorIdentity();
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"entregas" | "atividades">("entregas");

  const [atividades, setAtividades] = useState<AtividadeDocente[]>([]);
  const [entregas, setEntregas] = useState<EntregaDocente[]>([]);
  const [turmas, setTurmas] = useState<{ id: string; nome: string }[]>([]);

  // Modal Nova Atividade
  const [isNovaOpen, setIsNovaOpen] = useState(false);
  const [titulo, setTitulo] = useState("");
  const [instrucoes, setInstrucoes] = useState("");
  const [tipo, setTipo] = useState("texto");
  const [turmaId, setTurmaId] = useState("");
  const [prazo, setPrazo] = useState("");
  const [pontuacaoMax, setPontuacaoMax] = useState("10");
  const [savingAtividade, setSavingAtividade] = useState(false);
  const [modalAtivError, setModalAtivError] = useState<string | null>(null);

  // Modal Correção
  const [correcaoEntrega, setCorrecaoEntrega] = useState<EntregaDocente | null>(null);
  const [nota, setNota] = useState("");
  const [feedback, setFeedback] = useState("");
  const [motivoReenvio, setMotivoReenvio] = useState("");
  const [modoReenvio, setModoReenvio] = useState(false);
  const [savingCorrecao, setSavingCorrecao] = useState(false);
  const [modalCorrError, setModalCorrError] = useState<string | null>(null);

  const carregarDados = useCallback(async () => {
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
      const profId = identity.professorId;

      // 1. Carrega turmas do professor
      const { data: turmasData } = await supabase
        .from("turmas")
        .select("id, nome")
        .or(`professor_id.eq.${profId},professores_ids.cs.{${profId}}`)
        .neq("status", "arquivada");

      setTurmas(turmasData || []);
      if ((turmasData || []).length > 0 && !turmaId) {
        setTurmaId(turmasData![0].id);
      }

      // 2. Carrega atividades criadas pelo professor ou suas turmas
      const { data: ativData } = await supabase
        .from("atividades")
        .select("*")
        .order("created_at", { ascending: false });

      const rawAtiv = (ativData || []) as unknown as AtividadeDbRow[];
      const ativList: AtividadeDocente[] = rawAtiv.map((a) => ({
        id: a.id,
        titulo: a.titulo,
        instrucoes: a.instrucoes || "",
        tipo: a.tipo || "texto",
        status: a.status || "publicada",
        destinoTipo: a.destino_tipo || "turma",
        destinoId: a.destino_id,
        prazoEntrega: a.prazo_entrega,
        pontuacaoMaxima: a.pontuacao_maxima,
        created_at: a.created_at,
      }));
      setAtividades(ativList);

      const ativMap = new Map(ativList.map((a) => [a.id, a.titulo]));

      // 3. Carrega entregas dos alunos do professor
      const { data: entData } = await supabase
        .from("entregas_atividades")
        .select(`
          id, atividade_id, aluno_id, status, entregue_em, resposta_texto, resposta_link, pontuacao, feedback, motivo_reenvio,
          alunos ( id, nome_completo )
        `)
        .order("entregue_em", { ascending: false });

      const rawEnt = (entData || []) as unknown as EntregaDbRow[];
      const entList: EntregaDocente[] = rawEnt.map((e) => ({
        id: e.id,
        atividadeId: e.atividade_id,
        atividadeTitulo: ativMap.get(e.atividade_id) || "Atividade Prática",
        alunoId: e.aluno_id,
        alunoNome: e.alunos?.nome_completo || "Aluno",
        status: e.status || "pendente",
        entregueEm: e.entregue_em,
        respostaTexto: e.resposta_texto,
        respostaLink: e.resposta_link,
        pontuacao: e.pontuacao,
        feedback: e.feedback,
        motivoReenvio: e.motivo_reenvio,
      }));
      setEntregas(entList);
    } catch (err) {
      console.error("[Professor Atividades] Erro geral:", err);
    } finally {
      setLoading(false);
    }
  }, [identity?.professorId, turmaId]);

  useEffect(() => {
    carregarDados();
  }, [carregarDados]);

  const handleCriarAtividade = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalAtivError(null);

    if (!titulo.trim() || !turmaId) {
      setModalAtivError("Título e Turma de destino são obrigatórios.");
      return;
    }

    setSavingAtividade(true);
    try {
      const supabase = getBrowserSupabaseClient();
      if (!supabase) throw new Error("Cliente Supabase indisponível");

      const { error } = await supabase.from("atividades").insert({
        titulo: titulo.trim(),
        instrucoes: instrucoes.trim() || null,
        tipo,
        status: "publicada",
        destino_tipo: "turma",
        destino_id: turmaId,
        professor_id: identity?.professorId,
        pontuacao_maxima: Number(pontuacaoMax) || 10,
        prazo_entrega: prazo ? new Date(prazo).toISOString() : null,
        data_publicacao: new Date().toISOString().split("T")[0],
      });

      if (error) {
        setModalAtivError(error.message);
        setSavingAtividade(false);
        return;
      }

      setIsNovaOpen(false);
      setTitulo("");
      setInstrucoes("");
      await carregarDados();
    } catch (err: unknown) {
      setModalAtivError(err instanceof Error ? err.message : "Erro inesperado");
    } finally {
      setSavingAtividade(false);
    }
  };

  const handleSalvarCorrecao = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!correcaoEntrega) return;
    setModalCorrError(null);

    setSavingCorrecao(true);
    try {
      const supabase = getBrowserSupabaseClient();
      if (!supabase) throw new Error("Cliente Supabase indisponível");

      const payload: Record<string, unknown> = {
        professor_corretor_id: identity?.professorId,
        corrigido_em: new Date().toISOString(),
        feedback: feedback.trim() || null,
        updated_at: new Date().toISOString(),
      };

      if (modoReenvio) {
        if (!motivoReenvio.trim()) {
          setModalCorrError("Informe o motivo da solicitação de reenvio.");
          setSavingCorrecao(false);
          return;
        }
        payload.status = "reenvio_solicitado";
        payload.motivo_reenvio = motivoReenvio.trim();
      } else {
        payload.status = "corrigida";
        payload.pontuacao = nota ? Number(nota) : null;
      }

      const { error } = await supabase
        .from("entregas_atividades")
        .update(payload)
        .eq("id", correcaoEntrega.id);

      if (error) {
        setModalCorrError(error.message);
        setSavingCorrecao(false);
        return;
      }

      setCorrecaoEntrega(null);
      setNota("");
      setFeedback("");
      setMotivoReenvio("");
      setModoReenvio(false);
      await carregarDados();
    } catch (err: unknown) {
      setModalCorrError(err instanceof Error ? err.message : "Erro inesperado ao salvar correção.");
    } finally {
      setSavingCorrecao(false);
    }
  };

  const entregasPendentes = entregas.filter((e) => e.status === "pendente");

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Atividades & Correções
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Gerencie tarefas práticas das suas turmas e faça avaliações e pareceres.
          </p>
        </div>

        <button
          onClick={() => setIsNovaOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs sm:text-sm font-semibold shadow-md shadow-indigo-600/20 transition-all"
        >
          <Plus className="w-4 h-4" />
          <span>Criar Atividade</span>
        </button>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200">
        <button
          onClick={() => setActiveTab("entregas")}
          className={`pb-3 text-xs sm:text-sm font-semibold transition-colors relative ${
            activeTab === "entregas"
              ? "text-indigo-600 border-b-2 border-indigo-600"
              : "text-slate-500 hover:text-slate-900"
          }`}
        >
          <span>Entregas de Alunos</span>
          {entregasPendentes.length > 0 && (
            <span className="ml-2 bg-amber-100 text-amber-800 text-[10px] font-bold px-2 py-0.5 rounded-full">
              {entregasPendentes.length} pendente(s)
            </span>
          )}
        </button>

        <button
          onClick={() => setActiveTab("atividades")}
          className={`pb-3 text-xs sm:text-sm font-semibold transition-colors relative ${
            activeTab === "atividades"
              ? "text-indigo-600 border-b-2 border-indigo-600"
              : "text-slate-500 hover:text-slate-900"
          }`}
        >
          Minhas Atividades ({atividades.length})
        </button>
      </div>

      {/* Tab 1: Entregas */}
      {activeTab === "entregas" && (
        <div className="space-y-4">
          {loading ? (
            <div className="flex flex-col items-center justify-center min-h-[250px] gap-2">
              <div className="h-7 w-7 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
              <p className="text-xs text-slate-500">Carregando entregas...</p>
            </div>
          ) : entregas.length > 0 ? (
            <div className="space-y-3">
              {entregas.map((ent) => {
                const isPendente = ent.status === "pendente";

                return (
                  <div
                    key={ent.id}
                    className={`bg-white rounded-2xl p-4 sm:p-5 border transition-all ${
                      isPendente
                        ? "border-amber-200 bg-amber-50/20 shadow-xs"
                        : "border-slate-200/80"
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-slate-900 text-sm">
                            {ent.alunoNome}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                              isPendente
                                ? "bg-amber-100 text-amber-800"
                                : ent.status === "reenvio_solicitado"
                                ? "bg-red-100 text-red-800"
                                : "bg-emerald-100 text-emerald-800"
                            }`}
                          >
                            {ent.status}
                          </span>
                        </div>

                        <p className="text-xs text-slate-600 font-medium">
                          Atividade: {ent.atividadeTitulo}
                        </p>

                        <div className="text-[11px] text-slate-500 flex items-center gap-3">
                          <span>
                            Enviado em: {new Date(ent.entregueEm).toLocaleDateString("pt-BR")}
                          </span>
                          {ent.pontuacao !== null && (
                            <span className="font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md">
                              Nota: {ent.pontuacao}
                            </span>
                          )}
                        </div>

                        {ent.respostaTexto && (
                          <p className="text-xs text-slate-700 bg-white p-2 rounded-lg border border-slate-100 line-clamp-2 mt-1">
                            {ent.respostaTexto}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        {ent.respostaLink && (
                          <a
                            href={ent.respostaLink}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-2 rounded-xl bg-slate-100 text-slate-700 hover:text-indigo-600 transition-colors"
                            title="Abrir link do aluno"
                          >
                            <ExternalLink className="w-4 h-4" />
                          </a>
                        )}

                        <button
                          onClick={() => {
                            setCorrecaoEntrega(ent);
                            setNota(ent.pontuacao !== null ? String(ent.pontuacao) : "");
                            setFeedback(ent.feedback || "");
                            setModoReenvio(false);
                            setMotivoReenvio("");
                          }}
                          className={`px-4 py-2 rounded-xl text-xs font-semibold shadow-xs transition-colors ${
                            isPendente
                              ? "bg-amber-600 hover:bg-amber-700 text-white"
                              : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                          }`}
                        >
                          {isPendente ? "Corrigir Entrega" : "Ver / Alterar Parecer"}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="bg-white rounded-2xl p-12 text-center border border-slate-200">
              <FileCheck className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <h3 className="text-sm font-bold text-slate-800">Nenhuma entrega recebida</h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
                Quando seus alunos enviarem tarefas, elas aparecerão aqui para avaliação.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Minhas Atividades */}
      {activeTab === "atividades" && (
        <div className="space-y-4">
          {atividades.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {atividades.map((a) => (
                <div
                  key={a.id}
                  className="bg-white rounded-2xl p-5 border border-slate-200/80 flex flex-col justify-between"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full uppercase bg-indigo-50 text-indigo-700">
                        {a.tipo}
                      </span>
                      <span className="text-[10px] font-semibold text-slate-400">
                        Max: {a.pontuacaoMaxima || 10} pts
                      </span>
                    </div>

                    <h3 className="text-sm font-bold text-slate-900">{a.titulo}</h3>
                    {a.instrucoes && (
                      <p className="text-xs text-slate-600 line-clamp-3">{a.instrucoes}</p>
                    )}
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                    <span>
                      {a.prazoEntrega
                        ? `Prazo: ${new Date(a.prazoEntrega).toLocaleDateString("pt-BR")}`
                        : "Sem prazo fixo"}
                    </span>
                    <span className="capitalize">{a.status}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="bg-white rounded-2xl p-12 text-center border border-slate-200">
              <CheckSquare className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <h3 className="text-sm font-bold text-slate-800">Nenhuma atividade criada</h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
                Crie atividades práticas para desenvolver a escrita e fala dos seus alunos.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Modal Nova Atividade */}
      {isNovaOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="relative w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/50">
              <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                <CheckSquare className="w-5 h-5 text-indigo-600" />
                Criar Nova Atividade
              </h2>
              <button
                onClick={() => setIsNovaOpen(false)}
                className="p-1 text-slate-400 hover:bg-slate-200 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCriarAtividade} className="p-6 overflow-y-auto space-y-4 text-xs">
              {modalAtivError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 font-medium">
                  {modalAtivError}
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 mb-1">Turma de Destino *</label>
                <select
                  value={turmaId}
                  onChange={(e) => setTurmaId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 p-2.5 text-xs text-slate-800"
                  required
                >
                  {turmas.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nome}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Título da Atividade *</label>
                <input
                  type="text"
                  value={titulo}
                  onChange={(e) => setTitulo(e.target.value)}
                  placeholder="Ex: Redação - Formal Business Email"
                  className="w-full rounded-xl border border-slate-300 p-2.5 text-xs text-slate-800"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Tipo de Resposta</label>
                  <select
                    value={tipo}
                    onChange={(e) => setTipo(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 p-2 text-xs text-slate-800"
                  >
                    <option value="texto">Texto dissertativo</option>
                    <option value="link">Link externo / Gravação</option>
                    <option value="arquivo">Envio de arquivo</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Nota Máxima</label>
                  <input
                    type="number"
                    value={pontuacaoMax}
                    onChange={(e) => setPontuacaoMax(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 p-2 text-xs text-slate-800"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Prazo de Entrega (Opcional)</label>
                <input
                  type="date"
                  value={prazo}
                  onChange={(e) => setPrazo(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 p-2 text-xs text-slate-800"
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Instruções aos Alunos</label>
                <textarea
                  rows={3}
                  value={instrucoes}
                  onChange={(e) => setInstrucoes(e.target.value)}
                  placeholder="Descreva claramente o enunciado e os critérios esperados..."
                  className="w-full rounded-xl border border-slate-300 p-2 text-xs text-slate-800"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsNovaOpen(false)}
                  disabled={savingAtividade}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingAtividade || !titulo || !turmaId}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold shadow-xs disabled:opacity-50"
                >
                  {savingAtividade ? "Criando..." : "Publicar Atividade"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Correção */}
      {correcaoEntrega && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="relative w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/50">
              <h2 className="text-base font-bold text-slate-800 flex items-center gap-2">
                <FileCheck className="w-5 h-5 text-indigo-600" />
                Avaliação Pedagógica
              </h2>
              <button
                onClick={() => setCorrecaoEntrega(null)}
                className="p-1 text-slate-400 hover:bg-slate-200 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSalvarCorrecao} className="p-6 overflow-y-auto space-y-4 text-xs">
              {modalCorrError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 font-medium">
                  {modalCorrError}
                </div>
              )}

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
                <p className="font-bold text-slate-800">{correcaoEntrega.alunoNome}</p>
                <p className="text-slate-500">Atividade: {correcaoEntrega.atividadeTitulo}</p>
                {correcaoEntrega.respostaTexto && (
                  <div className="mt-2 pt-2 border-t border-slate-200 text-slate-700 italic">
                    &quot;{correcaoEntrega.respostaTexto}&quot;
                  </div>
                )}
              </div>

              {/* Toggle Modo Reenvio */}
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="chk-reenvio"
                  checked={modoReenvio}
                  onChange={(e) => setModoReenvio(e.target.checked)}
                  className="rounded-md border-slate-300 text-indigo-600 focus:ring-indigo-500 h-4 w-4"
                />
                <label htmlFor="chk-reenvio" className="font-bold text-slate-700">
                  Solicitar reenvio da atividade (o aluno deverá submeter nova versão)
                </label>
              </div>

              {modoReenvio ? (
                <div>
                  <label className="block font-bold text-amber-800 mb-1">
                    Motivo da Solicitação de Reenvio *
                  </label>
                  <textarea
                    rows={3}
                    value={motivoReenvio}
                    onChange={(e) => setMotivoReenvio(e.target.value)}
                    placeholder="Explique o que precisa ser ajustado ou completado..."
                    className="w-full rounded-xl border border-amber-300 p-2.5 text-xs text-slate-800 bg-amber-50/20"
                    required
                  />
                </div>
              ) : (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Nota Atribuída (0 a 10)</label>
                  <input
                    type="number"
                    step="0.5"
                    max="10"
                    min="0"
                    value={nota}
                    onChange={(e) => setNota(e.target.value)}
                    placeholder="Ex: 9.5"
                    className="w-full rounded-xl border border-slate-300 p-2 text-xs text-slate-800"
                  />
                </div>
              )}

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Parecer e Feedback ao Aluno
                </label>
                <textarea
                  rows={3}
                  value={feedback}
                  onChange={(e) => setFeedback(e.target.value)}
                  placeholder="Elogios, orientações de vocabulário e correções pontuais..."
                  className="w-full rounded-xl border border-slate-300 p-2.5 text-xs text-slate-800"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setCorrecaoEntrega(null)}
                  disabled={savingCorrecao}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingCorrecao}
                  className={`px-5 py-2 rounded-xl text-white text-xs font-semibold shadow-xs disabled:opacity-50 ${
                    modoReenvio ? "bg-amber-600 hover:bg-amber-700" : "bg-indigo-600 hover:bg-indigo-700"
                  }`}
                >
                  {savingCorrecao
                    ? "Salvando..."
                    : modoReenvio
                    ? "Confirmar Solicitação de Reenvio"
                    : "Concluir Correção"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
