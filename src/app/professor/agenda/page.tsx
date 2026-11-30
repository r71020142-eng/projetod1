"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  Calendar as CalendarIcon,
  Clock,
  Video,
  Plus,
  CheckCircle,
  User,
  Users,
  Search,
} from "lucide-react";
import { useProfessorIdentity } from "../ProfessorLayoutClient";
import { getBrowserSupabaseClient } from "@/lib/supabase/client";
import { utcToLocal } from "@/lib/dateUtils";
import { ProfessorAgendarAulaModal } from "@/components/professor/ProfessorAgendarAulaModal";
import { ProfessorZoomModal } from "@/components/professor/ProfessorZoomModal";
import { PresencaModal } from "@/components/admin/PresencaModal";
import { Aula, Turma, Aluno, RegistroPresencaItem } from "@/types";

interface TurmaAgendaRow {
  id: string;
  nome: string;
  idioma: string;
  nivel: string;
  modalidade: string;
  capacidade_maxima: number;
  dias_semana: string[] | null;
  horario: string;
  professor_id: string;
  professores_ids: string[] | null;
  status: string;
  data_inicio: string | null;
  data_fim: string | null;
  cor_tag: string | null;
}

interface AulaAgendaRow {
  id: string;
  turma_id: string;
  professor_id: string;
  inicio_em: string;
  fim_em: string;
  titulo: string;
  status: string;
  meeting_url: string | null;
  tipo: string | null;
  observacoes: string | null;
  created_at: string;
  presencas_aulas?: Array<{
    id: string;
    aula_id: string;
    aluno_id: string;
    matricula_id: string;
    status: string;
    justificativa: string | null;
    observacao_pedagogica: string | null;
    registrado_em: string;
  }>;
}

interface AulaComDetalhes {
  id: string;
  turmaId: string;
  turmaNome: string;
  modalidade: string;
  alunoNome?: string;
  totalAlunos: number;
  titulo: string;
  data: string; // YYYY-MM-DD
  horario: string; // HH:mm
  duracaoMinutos: number;
  status: string;
  meetingUrl: string | null;
  tipo: string;
  observacoes: string | null;
  aulaRaw: Aula;
}

export default function ProfessorAgendaPage() {
  const identity = useProfessorIdentity();
  const [loading, setLoading] = useState(true);
  const [aulas, setAulas] = useState<AulaComDetalhes[]>([]);
  const [turmas, setTurmas] = useState<Turma[]>([]);

  // View state: "diaria" | "semanal" | "lista"
  const [viewMode, setViewMode] = useState<"diaria" | "semanal" | "lista">("lista");
  const [filtroStatus, setFiltroStatus] = useState<string>("todas");
  const [busca, setBusca] = useState<string>("");

  // Modais
  const [isAgendarOpen, setIsAgendarOpen] = useState(false);
  const [zoomModalAula, setZoomModalAula] = useState<{ id: string; url: string | null; turmaNome: string } | null>(null);
  const [presencaAula, setPresencaAula] = useState<Aula | null>(null);
  const [cancelarAulaId, setCancelarAulaId] = useState<string | null>(null);
  const [motivoCancelamento, setMotivoCancelamento] = useState("");
  const [cancelling, setCancelling] = useState(false);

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
        .select("*")
        .or(`professor_id.eq.${profId},professores_ids.cs.{${profId}}`)
        .neq("status", "arquivada");

      const rawTurmasRows = (turmasData || []) as unknown as TurmaAgendaRow[];
      const rawTurmas: Turma[] = rawTurmasRows.map((t) => ({
        id: t.id,
        nome: t.nome,
        nivel: (t.nivel || "A1") as Turma["nivel"],
        modalidade: (t.modalidade || "grupo") as Turma["modalidade"],
        capacidade: t.capacidade_maxima || 10,
        objetivoPrincipal: "",
        professorId: t.professor_id,
        professoresIds: t.professores_ids || [],
        alunoIds: [],
        status: (t.status || "ativa") as Turma["status"],
        dataInicio: t.data_inicio || new Date().toISOString().split("T")[0],
        dataCadastro: new Date().toISOString(),
      }));

      setTurmas(rawTurmas);
      const turmasIds = rawTurmas.map((t) => t.id);

      // 2. Carrega matrículas e alunos vinculados
      const alunoDict: Record<string, Aluno> = {};
      const matriculasMap: Record<string, string[]> = {}; // turmaId -> alunoIds

      if (turmasIds.length > 0) {
        const { data: matData } = await supabase
          .from("matriculas_turmas")
          .select("aluno_id, turma_id")
          .in("turma_id", turmasIds)
          .neq("status", "cancelada");

        for (const m of matData || []) {
          if (!matriculasMap[m.turma_id]) matriculasMap[m.turma_id] = [];
          matriculasMap[m.turma_id].push(m.aluno_id);
        }

        const { data: alunosData } = await supabase
          .from("alunos")
          .select("id, nome_completo, email, telefone, avatar_url, nivel_operacional, status");

        for (const a of alunosData || []) {
          alunoDict[a.id] = {
            id: a.id,
            nomeCompleto: a.nome_completo,
            email: a.email,
            telefone: a.telefone,
            nivel: (a.nivel_operacional || "A1") as Aluno["nivel"],
            status: (a.status || "ativo") as Aluno["status"],
            avatarUrl: a.avatar_url,
            objetivoIngles: a.objetivo || "",
            dataCadastro: new Date().toISOString(),
          };
        }
      }

      // 3. Carrega aulas do professor
      const { data: aulasData, error: aulasError } = await supabase
        .from("aulas")
        .select(`
          id, turma_id, professor_id, inicio_em, fim_em, titulo, status, meeting_url, tipo, observacoes, created_at,
          presencas_aulas ( id, aula_id, aluno_id, matricula_id, status, justificativa, observacao_pedagogica, registrado_em )
        `)
        .eq("professor_id", profId)
        .order("inicio_em", { ascending: true });

      if (aulasError) {
        console.error("[Professor Agenda] Erro ao buscar aulas:", aulasError);
      }

      const rawAulasRows = (aulasData || []) as unknown as AulaAgendaRow[];
      const listaFormatada: AulaComDetalhes[] = rawAulasRows.map((a) => {
        const turma = rawTurmas.find((t) => t.id === a.turma_id);
        const { date, time } = utcToLocal(a.inicio_em);
        const inicioDate = new Date(a.inicio_em);
        const fimDate = new Date(a.fim_em);
        const duracao = Math.round((fimDate.getTime() - inicioDate.getTime()) / 60000) || 50;

        const alunosNaTurma = matriculasMap[a.turma_id] || [];
        let alunoNome: string | undefined = undefined;
        if (turma?.modalidade === "individual" && alunosNaTurma.length > 0) {
          const primeiroAlunoId = alunosNaTurma[0];
          alunoNome = alunoDict[primeiroAlunoId]?.nomeCompleto;
        }

        const presencasRecord: Record<string, RegistroPresencaItem> = {};
        if (a.presencas_aulas) {
          for (const pr of a.presencas_aulas) {
            presencasRecord[pr.aluno_id] = {
              status: pr.status as RegistroPresencaItem["status"],
              justificativa: pr.justificativa || undefined,
              observacao: pr.observacao_pedagogica || undefined,
              alunoId: pr.aluno_id,
              registradoEm: pr.registrado_em,
            };
          }
        }

        const aulaRaw: Aula = {
          id: a.id,
          turmaId: a.turma_id,
          professorId: a.professor_id,
          titulo: a.titulo,
          tipo: (a.tipo || "regular") as Aula["tipo"],
          data: date,
          horario: time,
          duracaoMinutos: duracao,
          meetingUrl: a.meeting_url || undefined,
          linkZoom: a.meeting_url || undefined,
          status: a.status as Aula["status"],
          observacoes: a.observacoes || undefined,
          presencas: presencasRecord,
          dataCadastro: a.created_at,
        };

        return {
          id: a.id,
          turmaId: a.turma_id,
          turmaNome: turma ? turma.nome : "Turma",
          modalidade: turma ? turma.modalidade : "turma",
          alunoNome,
          totalAlunos: alunosNaTurma.length,
          titulo: a.titulo,
          data: date,
          horario: time,
          duracaoMinutos: duracao,
          status: a.status,
          meetingUrl: a.meeting_url,
          tipo: a.tipo || "regular",
          observacoes: a.observacoes,
          aulaRaw,
        };
      });

      setAulas(listaFormatada);
    } catch (err) {
      console.error("[Professor Agenda] Erro geral:", err);
    } finally {
      setLoading(false);
    }
  }, [identity?.professorId]);

  useEffect(() => {
    carregarDados();
  }, [carregarDados]);

  const handleCancelarAula = async () => {
    if (!cancelarAulaId || !motivoCancelamento.trim()) return;

    setCancelling(true);
    try {
      const res = await fetch("/api/professor/agenda", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          aulaId: cancelarAulaId,
          action: "cancelar",
          motivo: motivoCancelamento.trim(),
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        alert(json.error || "Erro ao cancelar aula");
        return;
      }

      setCancelarAulaId(null);
      setMotivoCancelamento("");
      await carregarDados();
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Erro inesperado ao cancelar aula");
    } finally {
      setCancelling(false);
    }
  };

  // Filtragem de aulas
  const aulasFiltradas = useMemo(() => {
    const hoje = new Date().toISOString().split("T")[0];

    return aulas.filter((aula) => {
      // Filtro status
      if (filtroStatus === "agendada" && aula.status !== "agendada") return false;
      if (filtroStatus === "concluida" && aula.status !== "concluida") return false;
      if (filtroStatus === "cancelada" && aula.status !== "cancelada") return false;
      if (filtroStatus === "passadas" && aula.data >= hoje) return false;

      // Filtro de busca
      if (busca.trim()) {
        const q = busca.toLowerCase();
        const matchTitulo = aula.titulo.toLowerCase().includes(q);
        const matchTurma = aula.turmaNome.toLowerCase().includes(q);
        const matchAluno = aula.alunoNome?.toLowerCase().includes(q);
        if (!matchTitulo && !matchTurma && !matchAluno) return false;
      }

      // Visualização Diária vs Semanal
      if (viewMode === "diaria") {
        return aula.data === hoje;
      }

      return true;
    });
  }, [aulas, filtroStatus, busca, viewMode]);

  return (
    <div className="space-y-6">
      {/* Header com Ações */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Minha Agenda de Aulas
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Acompanhe suas aulas programadas, adicione links do Zoom e registre presenças.
          </p>
        </div>

        <button
          onClick={() => setIsAgendarOpen(true)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-semibold shadow-md shadow-indigo-600/20 transition-all focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Agendar Aula</span>
        </button>
      </div>

      {/* Controles de Visualização e Filtro */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        {/* View Mode Buttons */}
        <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-xl w-fit">
          <button
            onClick={() => setViewMode("lista")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              viewMode === "lista"
                ? "bg-white text-indigo-700 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Lista Completa
          </button>
          <button
            onClick={() => setViewMode("diaria")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              viewMode === "diaria"
                ? "bg-white text-indigo-700 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Hoje
          </button>
          <button
            onClick={() => setViewMode("semanal")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              viewMode === "semanal"
                ? "bg-white text-indigo-700 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            Semanal
          </button>
        </div>

        {/* Busca e Filtro de Status */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" aria-hidden="true" />
            <input
              type="text"
              placeholder="Buscar por turma, aula ou aluno..."
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs text-slate-800 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
            />
          </div>

          <select
            value={filtroStatus}
            onChange={(e) => setFiltroStatus(e.target.value)}
            className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs text-slate-700 bg-white focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
          >
            <option value="todas">Todos os status</option>
            <option value="agendada">Apenas Agendadas</option>
            <option value="concluida">Apenas Concluídas</option>
            <option value="passadas">Chamadas Pendentes</option>
            <option value="cancelada">Canceladas</option>
          </select>
        </div>
      </div>

      {/* Lista de Aulas */}
      {loading ? (
        <div className="flex flex-col items-center justify-center min-h-[300px] gap-2">
          <div className="h-7 w-7 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
          <p className="text-xs text-slate-500">Carregando sua agenda docente...</p>
        </div>
      ) : aulasFiltradas.length > 0 ? (
        <div className="space-y-3">
          {aulasFiltradas.map((aula) => {
            const isCancelada = aula.status === "cancelada";
            const isConcluida = aula.status === "concluida";

            return (
              <div
                key={aula.id}
                className={`bg-white rounded-2xl p-4 sm:p-5 border transition-all ${
                  isCancelada
                    ? "border-slate-200 bg-slate-50/60 opacity-75"
                    : isConcluida
                    ? "border-emerald-200/80 bg-emerald-50/20"
                    : "border-slate-200/80 hover:border-indigo-300 shadow-xs"
                }`}
              >
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  {/* Informações da Aula */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-slate-900 text-base">{aula.titulo}</span>

                      {/* Tag do Tipo */}
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                          aula.tipo === "reposicao"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-indigo-50 text-indigo-700"
                        }`}
                      >
                        {aula.tipo}
                      </span>

                      {/* Status */}
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                          isCancelada
                            ? "bg-red-100 text-red-700"
                            : isConcluida
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-blue-100 text-blue-800"
                        }`}
                      >
                        {aula.status}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
                      {/* Destaque para Aluno em Aula Individual */}
                      {aula.alunoNome ? (
                        <div className="flex items-center gap-1.5 font-semibold text-indigo-900 bg-indigo-50/80 px-2.5 py-1 rounded-lg border border-indigo-200/60">
                          <User className="w-3.5 h-3.5 text-indigo-600" aria-hidden="true" />
                          <span>Aluno: {aula.alunoNome}</span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5 text-slate-700 font-medium">
                          <Users className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                          <span>
                            {aula.turmaNome} ({aula.totalAlunos} alunos)
                          </span>
                        </div>
                      )}

                      <div className="flex items-center gap-1.5 text-slate-500">
                        <CalendarIcon className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{aula.data}</span>
                      </div>

                      <div className="flex items-center gap-1.5 text-slate-500">
                        <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          {aula.horario} ({aula.duracaoMinutos} min)
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Ações da Aula */}
                  <div className="flex flex-wrap items-center gap-2 pt-2 md:pt-0 border-t md:border-t-0 border-slate-100">
                    {/* Botão Zoom */}
                    {aula.meetingUrl ? (
                      <a
                        href={aula.meetingUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-xs font-semibold transition-colors"
                      >
                        <Video className="w-3.5 h-3.5 text-indigo-600" aria-hidden="true" />
                        <span>Entrar no Zoom</span>
                      </a>
                    ) : !isCancelada && !isConcluida ? (
                      <button
                        onClick={() =>
                          setZoomModalAula({
                            id: aula.id,
                            url: aula.meetingUrl,
                            turmaNome: aula.turmaNome,
                          })
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-dashed border-indigo-300 hover:border-indigo-500 text-indigo-600 text-xs font-semibold transition-colors"
                      >
                        <Video className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Adicionar Zoom</span>
                      </button>
                    ) : null}

                    {/* Editar Zoom */}
                    {aula.meetingUrl && !isCancelada && !isConcluida && (
                      <button
                        onClick={() =>
                          setZoomModalAula({
                            id: aula.id,
                            url: aula.meetingUrl,
                            turmaNome: aula.turmaNome,
                          })
                        }
                        className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg text-xs"
                        title="Alterar Link Zoom"
                      >
                        Editar Link
                      </button>
                    )}

                    {/* Fazer Chamada */}
                    {!isCancelada && (
                      <button
                        onClick={() => setPresencaAula(aula.aulaRaw)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs transition-colors"
                      >
                        <CheckCircle className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{isConcluida ? "Ver Presença" : "Fazer Chamada"}</span>
                      </button>
                    )}

                    {/* Cancelar Aula */}
                    {!isCancelada && !isConcluida && (
                      <button
                        onClick={() => setCancelarAulaId(aula.id)}
                        className="px-2.5 py-1.5 text-xs font-medium text-red-600 hover:bg-red-50 rounded-xl transition-colors"
                      >
                        Cancelar
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white rounded-2xl p-12 text-center border border-slate-200">
          <CalendarIcon className="w-10 h-10 text-slate-300 mx-auto mb-3" aria-hidden="true" />
          <h3 className="text-sm font-bold text-slate-800">Nenhuma aula encontrada</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
            Não foram encontradas aulas correspondentes aos filtros selecionados.
          </p>
        </div>
      )}

      {/* Modal de Agendamento */}
      <ProfessorAgendarAulaModal
        isOpen={isAgendarOpen}
        professorId={identity?.professorId || ""}
        turmas={turmas}
        onClose={() => setIsAgendarOpen(false)}
        onSuccess={carregarDados}
      />

      {/* Modal de Atualização de Zoom */}
      <ProfessorZoomModal
        isOpen={Boolean(zoomModalAula)}
        aulaId={zoomModalAula?.id || null}
        currentZoomUrl={zoomModalAula?.url}
        turmaNome={zoomModalAula?.turmaNome}
        onClose={() => setZoomModalAula(null)}
        onSuccess={carregarDados}
      />

      {/* Modal de Chamada / Presença */}
      {presencaAula && (
        <PresencaModal
          isOpen={Boolean(presencaAula)}
          aula={presencaAula}
          onClose={() => setPresencaAula(null)}
          onSuccess={() => {
            setPresencaAula(null);
            carregarDados();
          }}
        />
      )}

      {/* Modal de Confirmação de Cancelamento */}
      {cancelarAulaId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-2xl space-y-4">
            <h3 className="text-base font-bold text-slate-900">Cancelar Aula</h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              Informe o motivo do cancelamento da aula. Esta ação será registrada no histórico e não poderá ser desfeita.
            </p>
            <textarea
              value={motivoCancelamento}
              onChange={(e) => setMotivoCancelamento(e.target.value)}
              placeholder="Ex: Imprevisto de saúde / reagendada para nova data..."
              rows={3}
              className="w-full rounded-xl border border-slate-300 p-2.5 text-xs text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-red-500"
            />
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => {
                  setCancelarAulaId(null);
                  setMotivoCancelamento("");
                }}
                disabled={cancelling}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl"
              >
                Voltar
              </button>
              <button
                type="button"
                onClick={handleCancelarAula}
                disabled={cancelling || !motivoCancelamento.trim()}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-xl shadow-xs disabled:opacity-50"
              >
                {cancelling ? "Cancelando..." : "Confirmar Cancelamento"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
