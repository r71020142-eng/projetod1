"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  BarChart2,
  Star,
  Filter,
  Search,
  TrendingUp,
  MessageSquare,
  ShieldCheck,
  Users,
} from "lucide-react";
import { useProfessorIdentity } from "../ProfessorLayoutClient";
import { getBrowserSupabaseClient } from "@/lib/supabase/client";

interface FallbackRow {
  id: string;
  aula_id: string;
  turma_id: string | null;
  nota: number | null;
  comentario: string | null;
  created_at: string;
  aulas: { id: string; titulo: string; data: string; horario: string } | null;
  turmas: { id: string; nome: string } | null;
}

interface AvaliacaoDbRow {
  id: string;
  titulo: string;
  tipo: string | null;
  status: string | null;
  destino_turma_id?: string;
}

interface AvaliacaoPedagogicaItem {
  id: string;
  titulo: string;
  tipo: string;
  status: string;
  turmaId?: string;
}

interface FeedbackItem {
  id: string;
  aulaId: string;
  aulaTitulo: string;
  aulaData: string;
  aulaHorario: string;
  turmaId?: string;
  turmaNome: string;
  nota: 1 | 2 | 3 | 4 | 5;
  comentario: string | null;
  data: string;
}

interface MetricasDocente {
  total: number;
  mediaGeral: number;
  media30Dias: number;
  distribuicao: Record<1 | 2 | 3 | 4 | 5, number>;
}

export default function ProfessorAvaliacoesPage() {
  const identity = useProfessorIdentity();
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"feedbacks" | "pedagogicas">("feedbacks");

  const [avaliacoesPedagogicas, setAvaliacoesPedagogicas] = useState<AvaliacaoPedagogicaItem[]>([]);
  const [feedbacks, setFeedbacks] = useState<FeedbackItem[]>([]);
  const [metricas, setMetricas] = useState<MetricasDocente>({
    total: 0,
    mediaGeral: 0,
    media30Dias: 0,
    distribuicao: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
  });

  // Filtros
  const [filtroPeriodo, setFiltroPeriodo] = useState<"todos" | "7d" | "30d" | "90d">("todos");
  const [filtroNota, setFiltroNota] = useState<string>("todas");
  const [filtroTurma, setFiltroTurma] = useState<string>("todas");
  const [busca, setBusca] = useState<string>("");

  useEffect(() => {
    async function carregarDados() {
      if (!identity?.professorId) {
        setLoading(false);
        return;
      }

      setLoading(true);

      try {
        const profId = identity.professorId;
        const supabase = getBrowserSupabaseClient();

        // 1. Carrega feedbacks anônimos via API do professor
        const res = await fetch("/api/professor/avaliacoes");
        if (res.ok) {
          const json = await res.json();
          if (json.success) {
            setFeedbacks(json.feedbacks || []);
            setMetricas(json.metricas || {
              total: 0,
              mediaGeral: 0,
              media30Dias: 0,
              distribuicao: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
            });
          }
        } else if (supabase) {
          // Fallback seguro direto no Supabase (SEM referências a alunos)
          const { data: rows } = await supabase
            .from("avaliacoes_aulas")
            .select(`
              id,
              aula_id,
              turma_id,
              professor_id,
              nota,
              comentario,
              status,
              created_at,
              aulas ( id, titulo, data, horario ),
              turmas ( id, nome )
            `)
            .eq("professor_id", profId)
            .neq("status", "invalidada")
            .order("created_at", { ascending: false });

          const rawList = (rows as unknown as FallbackRow[]) || [];
          const dist: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
          let soma = 0;

          const fbs: FeedbackItem[] = rawList.map((r) => {
            const n = (r.nota && r.nota >= 1 && r.nota <= 5 ? r.nota : 5) as 1 | 2 | 3 | 4 | 5;
            dist[n] = (dist[n] || 0) + 1;
            soma += n;

            return {
              id: r.id,
              aulaId: r.aula_id,
              aulaTitulo: r.aulas?.titulo || "Aula",
              aulaData: r.aulas?.data || "",
              aulaHorario: r.aulas?.horario || "",
              turmaId: r.turma_id || undefined,
              turmaNome: r.turmas?.nome || "Turma",
              nota: n,
              comentario: r.comentario || null,
              data: r.created_at,
            };
          });

          const total = fbs.length;
          const media = total > 0 ? Number((soma / total).toFixed(1)) : 0;

          setFeedbacks(fbs);
          setMetricas({
            total,
            mediaGeral: media,
            media30Dias: media,
            distribuicao: dist,
          });
        }

        // 2. Carrega avaliações pedagógicas (provas/exercícios)
        if (supabase) {
          const { data: turmasData } = await supabase
            .from("turmas")
            .select("id")
            .or(`professor_id.eq.${profId},professores_ids.cs.{${profId}}`);

          const rawTurmas = (turmasData || []) as Array<{ id: string }>;
          const turmasIds = rawTurmas.map((t) => t.id);

          let avList: AvaliacaoDbRow[] = [];
          if (turmasIds.length > 0) {
            const { data: avData } = await supabase
              .from("avaliacoes")
              .select("id, titulo, tipo, status, destino_turma_id")
              .or(`professor_id.eq.${profId},destino_turma_id.in.(${turmasIds.join(",")})`);
            avList = (avData as AvaliacaoDbRow[]) || [];
          }

          setAvaliacoesPedagogicas(
            avList.map((a) => ({
              id: a.id,
              titulo: a.titulo,
              tipo: a.tipo || "mista",
              status: a.status || "publicada",
              turmaId: a.destino_turma_id,
            }))
          );
        }
      } catch (err) {
        console.error("[Professor Avaliações] Erro geral:", err);
      } finally {
        setLoading(false);
      }
    }

    carregarDados();
  }, [identity]);

  // Lista única de turmas presentes nos feedbacks para o filtro
  const turmasDisponiveis = useMemo(() => {
    const map = new Map<string, string>();
    for (const fb of feedbacks) {
      if (fb.turmaId && fb.turmaNome) {
        map.set(fb.turmaId, fb.turmaNome);
      }
    }
    return Array.from(map.entries()).map(([id, nome]) => ({ id, nome }));
  }, [feedbacks]);

  // Aplicação dos filtros sobre os feedbacks
  const feedbacksFiltrados = useMemo(() => {
    return feedbacks.filter((fb) => {
      // Filtro de nota
      if (filtroNota !== "todas" && fb.nota !== parseInt(filtroNota, 10)) {
        return false;
      }

      // Filtro de turma
      if (filtroTurma !== "todas" && fb.turmaId !== filtroTurma) {
        return false;
      }

      // Filtro de período
      if (filtroPeriodo !== "todos") {
        const itemDate = new Date(fb.data).getTime();
        const now = Date.now();
        const days = filtroPeriodo === "7d" ? 7 : filtroPeriodo === "30d" ? 30 : 90;
        if (now - itemDate > days * 24 * 60 * 60 * 1000) {
          return false;
        }
      }

      // Busca textual por aula ou comentário
      if (busca.trim()) {
        const q = busca.toLowerCase();
        const matchTitulo = fb.aulaTitulo.toLowerCase().includes(q);
        const matchComentario = fb.comentario?.toLowerCase().includes(q) || false;
        const matchTurma = fb.turmaNome.toLowerCase().includes(q);
        if (!matchTitulo && !matchComentario && !matchTurma) {
          return false;
        }
      }

      return true;
    });
  }, [feedbacks, filtroNota, filtroTurma, filtroPeriodo, busca]);

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            Avaliações e Percepção dos Alunos
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Acompanhe o nível de satisfação pós-aula das suas turmas e comentários pedagógicos anônimos.
          </p>
        </div>

        {/* Badge Informativo de Privacidade */}
        <div className="flex items-center gap-2 bg-indigo-50 border border-indigo-200/80 px-3.5 py-1.5 rounded-2xl text-xs text-indigo-900 self-start sm:self-auto">
          <ShieldCheck className="w-4 h-4 text-indigo-600 shrink-0" />
          <span className="font-semibold">Feedbacks 100% Anônimos</span>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-4 border-b border-slate-200 text-xs sm:text-sm font-semibold">
        <button
          type="button"
          onClick={() => setActiveTab("feedbacks")}
          className={`pb-3 transition-colors relative flex items-center gap-1.5 ${
            activeTab === "feedbacks"
              ? "text-amber-600 border-b-2 border-amber-600"
              : "text-slate-500 hover:text-slate-900"
          }`}
        >
          <Star className="w-4 h-4 fill-amber-500 text-amber-500" />
          <span>Feedbacks Pós-Aula ({feedbacks.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("pedagogicas")}
          className={`pb-3 transition-colors relative flex items-center gap-1.5 ${
            activeTab === "pedagogicas"
              ? "text-indigo-600 border-b-2 border-indigo-600"
              : "text-slate-500 hover:text-slate-900"
          }`}
        >
          <BarChart2 className="w-4 h-4 text-indigo-600" />
          <span>Provas & Avaliações ({avaliacoesPedagogicas.length})</span>
        </button>
      </div>

      {/* TAB 1: FEEDBACKS PÓS-AULA DOS ALUNOS */}
      {activeTab === "feedbacks" && (
        <div className="space-y-6">
          {/* CARDS DE RESUMO E MÉTRICAS */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* 1. Média Geral */}
            <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs flex flex-col justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Média Geral de Satisfação
              </span>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-3xl sm:text-4xl font-black text-amber-600">
                  {metricas.mediaGeral > 0 ? metricas.mediaGeral.toFixed(1) : "—"}
                </span>
                <span className="text-sm font-bold text-slate-400">/ 5.0</span>
              </div>
              <div className="mt-3 flex items-center gap-1 text-amber-400">
                {[1, 2, 3, 4, 5].map((i) => (
                  <Star
                    key={i}
                    className={`w-4 h-4 ${
                      i <= Math.round(metricas.mediaGeral)
                        ? "fill-amber-400 text-amber-400"
                        : "fill-slate-100 text-slate-200"
                    }`}
                  />
                ))}
              </div>
            </div>

            {/* 2. Total de Avaliações */}
            <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs flex flex-col justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Total de Avaliações Recebidas
              </span>
              <div className="mt-3">
                <span className="text-3xl sm:text-4xl font-black text-slate-900">
                  {metricas.total}
                </span>
                <span className="text-xs text-slate-500 block mt-1">
                  Registros válidos de alunos presentes
                </span>
              </div>
              <div className="mt-3 text-xs font-semibold text-emerald-700 flex items-center gap-1.5">
                <Users className="w-4 h-4 text-emerald-600" />
                <span>Docente ativo</span>
              </div>
            </div>

            {/* 3. Tendência 30 Dias */}
            <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs flex flex-col justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                Tendência nos Últimos 30 Dias
              </span>
              <div className="mt-3 flex items-baseline gap-2">
                <span className="text-3xl sm:text-4xl font-black text-indigo-600">
                  {metricas.media30Dias > 0 ? metricas.media30Dias.toFixed(1) : "—"}
                </span>
                <span className="text-sm font-bold text-slate-400">/ 5.0</span>
              </div>
              <div className="mt-3 text-xs font-semibold text-slate-600 flex items-center gap-1.5">
                <TrendingUp className="w-4 h-4 text-indigo-600" />
                <span>{metricas.total > 0 ? "Ritmo contínuo de aulas" : "Aguardando novas aulas"}</span>
              </div>
            </div>
          </div>

          {/* DISTRIBUIÇÃO DE NOTAS DE 1 A 5 ESTRELAS */}
          <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/80 shadow-xs">
            <h2 className="text-sm font-black text-slate-900 mb-4 tracking-tight">
              Distribuição de Avaliações (1 a 5 estrelas)
            </h2>
            <div className="space-y-2.5">
              {([5, 4, 3, 2, 1] as const).map((estrela) => {
                const count = metricas.distribuicao[estrela] || 0;
                const pct = metricas.total > 0 ? Math.round((count / metricas.total) * 100) : 0;

                return (
                  <div key={estrela} className="flex items-center gap-3 text-xs">
                    <span className="w-16 font-bold text-slate-700 flex items-center gap-1">
                      <span>{estrela}</span>
                      <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400 inline" />
                    </span>

                    <div className="flex-1 h-3 rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          estrela >= 4
                            ? "bg-amber-400"
                            : estrela === 3
                            ? "bg-amber-300"
                            : "bg-rose-400"
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    <span className="w-20 text-right font-semibold text-slate-500">
                      {count} ({pct}%)
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* BARRA DE FILTROS E BUSCA */}
          <div className="bg-white rounded-3xl p-4 sm:p-5 border border-slate-200/80 shadow-xs space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
              <Filter className="w-4 h-4 text-amber-600" />
              <span>Filtros de Feedbacks</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {/* Filtro Período */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Período
                </label>
                <select
                  value={filtroPeriodo}
                  onChange={(e) => setFiltroPeriodo(e.target.value as "todos" | "7d" | "30d" | "90d")}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 p-2 text-xs text-slate-900 focus:border-amber-500 focus:outline-none"
                >
                  <option value="todos">Todo o período</option>
                  <option value="7d">Últimos 7 dias</option>
                  <option value="30d">Últimos 30 dias</option>
                  <option value="90d">Últimos 90 dias</option>
                </select>
              </div>

              {/* Filtro Nota */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Classificação por Estrelas
                </label>
                <select
                  value={filtroNota}
                  onChange={(e) => setFiltroNota(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 p-2 text-xs text-slate-900 focus:border-amber-500 focus:outline-none"
                >
                  <option value="todas">Todas as notas</option>
                  <option value="5">5 estrelas (Excelente)</option>
                  <option value="4">4 estrelas (Bom)</option>
                  <option value="3">3 estrelas (Regular)</option>
                  <option value="2">2 estrelas (Insatisfeito)</option>
                  <option value="1">1 estrela (Muito insatisfeito)</option>
                </select>
              </div>

              {/* Filtro Turma */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Turma
                </label>
                <select
                  value={filtroTurma}
                  onChange={(e) => setFiltroTurma(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 p-2 text-xs text-slate-900 focus:border-amber-500 focus:outline-none"
                >
                  <option value="todas">Todas as turmas</option>
                  {turmasDisponiveis.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nome}
                    </option>
                  ))}
                </select>
              </div>

              {/* Busca por texto */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Buscar
                </label>
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-3" />
                  <input
                    type="text"
                    value={busca}
                    onChange={(e) => setBusca(e.target.value)}
                    placeholder="Aula ou comentário..."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-8 pr-2.5 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-amber-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* LISTA DE FEEDBACKS ANÔNIMOS */}
          <div className="space-y-3">
            {loading ? (
              <div className="flex flex-col items-center justify-center min-h-[220px] gap-2">
                <div className="h-7 w-7 animate-spin rounded-full border-4 border-amber-500 border-t-transparent" />
                <p className="text-xs text-slate-500">Carregando feedbacks...</p>
              </div>
            ) : feedbacksFiltrados.length > 0 ? (
              feedbacksFiltrados.map((fb) => (
                <div
                  key={fb.id}
                  className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs space-y-3 transition-all hover:border-amber-200"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-100">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">{fb.aulaTitulo}</h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        <span>Turma: {fb.turmaNome}</span>
                        {fb.aulaData && ` • Aula de ${fb.aulaData}`}
                        <span> • Enviado em {new Date(fb.data).toLocaleDateString("pt-BR")}</span>
                      </p>
                    </div>

                    <div className="flex items-center gap-2 self-start sm:self-auto">
                      <div className="flex items-center gap-1 bg-amber-50 px-3 py-1 rounded-xl border border-amber-200">
                        <Star className="w-4 h-4 text-amber-500 fill-amber-400" />
                        <span className="text-xs font-black text-amber-950">
                          {fb.nota} de 5
                        </span>
                      </div>
                      <span className="text-[11px] font-semibold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-lg">
                        Anônimo
                      </span>
                    </div>
                  </div>

                  {fb.comentario ? (
                    <div className="bg-slate-50/80 p-3.5 rounded-2xl border border-slate-100 text-xs text-slate-800 space-y-1">
                      <div className="flex items-center gap-1.5 font-bold text-slate-700">
                        <MessageSquare className="w-3.5 h-3.5 text-slate-400" />
                        <span>Comentário do Aluno:</span>
                      </div>
                      <p className="italic leading-relaxed pl-5 text-slate-700">
                        &ldquo;{fb.comentario}&rdquo;
                      </p>
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-400 italic">
                      Nenhum comentário por escrito adicionado.
                    </p>
                  )}
                </div>
              ))
            ) : (
              <div className="bg-white rounded-3xl p-12 text-center border border-slate-200">
                <Star className="w-10 h-10 text-slate-300 mx-auto mb-3" />
                <h3 className="text-sm font-bold text-slate-800">
                  Nenhum feedback encontrado com os filtros selecionados
                </h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
                  Ajuste os filtros de período, nota ou turma para visualizar as avaliações dos alunos.
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: PROVAS E AVALIAÇÕES FORMAIS */}
      {activeTab === "pedagogicas" && (
        <div className="space-y-4">
          {avaliacoesPedagogicas.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {avaliacoesPedagogicas.map((av) => (
                <div
                  key={av.id}
                  className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs flex flex-col justify-between"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full uppercase bg-indigo-50 text-indigo-700">
                        {av.tipo}
                      </span>
                      <span className="text-[10px] font-semibold text-slate-400 capitalize">
                        {av.status}
                      </span>
                    </div>

                    <h3 className="text-sm font-bold text-slate-900">{av.titulo}</h3>
                  </div>

                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                    <span className="text-slate-500">Turma vinculada</span>
                    <span className="font-semibold text-indigo-600">Ver detalhes</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="bg-white rounded-3xl p-12 text-center border border-slate-200">
              <BarChart2 className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <h3 className="text-sm font-bold text-slate-800">Nenhuma avaliação formal atribuída</h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
                As provas pedagógicas e simulados criados pela coordenação para as suas turmas aparecerão aqui.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
