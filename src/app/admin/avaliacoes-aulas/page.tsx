"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  Star,
  AlertTriangle,
  CheckCircle2,
  Filter,
  Search,
  MessageSquare,
  ShieldAlert,
  Ban,
  Clock,
  FileEdit,
  X,
} from "lucide-react";

interface AvaliacaoAdminItem {
  id: string;
  aulaId: string;
  aulaTitulo: string;
  aulaData: string;
  aulaHorario: string;
  turmaId?: string;
  turmaNome: string;
  alunoId: string;
  alunoNome: string;
  alunoEmail: string;
  professorId?: string;
  professorNome: string;
  nota: number;
  comentario: string | null;
  status: "pendente_analise" | "analisada" | "requer_atencao" | "invalidada";
  observacaoInterna: string | null;
  analisadoPor: string | null;
  analisadoEm: string | null;
  invalidadoPor: string | null;
  invalidadoEm: string | null;
  justificativaInvalidacao: string | null;
  createdAt: string;
  updatedAt: string;
}

interface MetricasAdmin {
  total: number;
  totalValidas: number;
  mediaGeral: number;
  distribuicao: Record<1 | 2 | 3 | 4 | 5, number>;
  totalRequerAtencao: number;
  totalAnalisadas: number;
  totalPendentes: number;
  totalInvalidadas: number;
}

export default function AdminAvaliacoesAulasPage() {
  const [loading, setLoading] = useState(true);
  const [avaliacoes, setAvaliacoes] = useState<AvaliacaoAdminItem[]>([]);
  const [metricas, setMetricas] = useState<MetricasAdmin>({
    total: 0,
    totalValidas: 0,
    mediaGeral: 0,
    distribuicao: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
    totalRequerAtencao: 0,
    totalAnalisadas: 0,
    totalPendentes: 0,
    totalInvalidadas: 0,
  });

  // Filtros
  const [filtroStatus, setFiltroStatus] = useState<string>("todos");
  const [filtroNota, setFiltroNota] = useState<string>("todas");
  const [filtroProfessor, setFiltroProfessor] = useState<string>("todos");
  const [filtroTurma, setFiltroTurma] = useState<string>("todos");
  const [filtroComentario, setFiltroComentario] = useState<string>("todos");
  const [busca, setBusca] = useState<string>("");

  // Modais de Ação
  const [modalAnalisar, setModalAnalisar] = useState<AvaliacaoAdminItem | null>(null);
  const [observacaoInterna, setObservacaoInterna] = useState("");
  const [submittingAcao, setSubmittingAcao] = useState(false);

  const [modalInvalidar, setModalInvalidar] = useState<AvaliacaoAdminItem | null>(null);
  const [justificativaInvalidacao, setJustificativaInvalidacao] = useState("");
  const [erroInvalidacao, setErroInvalidacao] = useState<string | null>(null);

  const carregarDados = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/avaliacoes-aulas");
      if (res.ok) {
        const json = await res.json();
        if (json.success) {
          setAvaliacoes(json.avaliacoes || []);
          setMetricas(json.metricas || {
            total: 0,
            totalValidas: 0,
            mediaGeral: 0,
            distribuicao: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
            totalRequerAtencao: 0,
            totalAnalisadas: 0,
            totalPendentes: 0,
            totalInvalidadas: 0,
          });
        }
      }
    } catch (err) {
      console.error("[Admin Avaliações Aulas] Erro ao carregar:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    carregarDados();
  }, [carregarDados]);

  // Professores e turmas para os selects de filtro
  const professoresDisponiveis = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of avaliacoes) {
      if (item.professorId && item.professorNome) {
        map.set(item.professorId, item.professorNome);
      }
    }
    return Array.from(map.entries()).map(([id, nome]) => ({ id, nome }));
  }, [avaliacoes]);

  const turmasDisponiveis = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of avaliacoes) {
      if (item.turmaId && item.turmaNome) {
        map.set(item.turmaId, item.turmaNome);
      }
    }
    return Array.from(map.entries()).map(([id, nome]) => ({ id, nome }));
  }, [avaliacoes]);

  // Lista filtrada
  const avaliacoesFiltradas = useMemo(() => {
    return avaliacoes.filter((av) => {
      if (filtroStatus !== "todos") {
        if (filtroStatus === "requer_atencao") {
          if (av.status !== "requer_atencao" && av.nota > 2) return false;
        } else if (av.status !== filtroStatus) {
          return false;
        }
      }

      if (filtroNota !== "todas" && av.nota !== parseInt(filtroNota, 10)) {
        return false;
      }

      if (filtroProfessor !== "todos" && av.professorId !== filtroProfessor) {
        return false;
      }

      if (filtroTurma !== "todos" && av.turmaId !== filtroTurma) {
        return false;
      }

      if (filtroComentario === "com" && !av.comentario) return false;
      if (filtroComentario === "sem" && av.comentario) return false;

      if (busca.trim()) {
        const q = busca.toLowerCase();
        const matchAluno = av.alunoNome.toLowerCase().includes(q) || av.alunoEmail.toLowerCase().includes(q);
        const matchProf = av.professorNome.toLowerCase().includes(q);
        const matchAula = av.aulaTitulo.toLowerCase().includes(q);
        const matchComentario = av.comentario?.toLowerCase().includes(q) || false;
        if (!matchAluno && !matchProf && !matchAula && !matchComentario) return false;
      }

      return true;
    });
  }, [avaliacoes, filtroStatus, filtroNota, filtroProfessor, filtroTurma, filtroComentario, busca]);

  // Ação: Confirmar Analisada
  const handleConfirmarAnalisada = async () => {
    if (!modalAnalisar) return;
    setSubmittingAcao(true);

    try {
      const res = await fetch("/api/admin/avaliacoes-aulas", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          acao: "analisar",
          avaliacaoId: modalAnalisar.id,
          observacao: observacaoInterna,
        }),
      });

      if (res.ok) {
        setModalAnalisar(null);
        setObservacaoInterna("");
        await carregarDados();
      } else {
        const json = await res.json();
        alert(json.error || "Erro ao salvar análise.");
      }
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Erro ao salvar.");
    } finally {
      setSubmittingAcao(false);
    }
  };

  // Ação: Confirmar Invalidação
  const handleConfirmarInvalidacao = async () => {
    if (!modalInvalidar) return;
    if (!justificativaInvalidacao.trim() || justificativaInvalidacao.trim().length < 3) {
      setErroInvalidacao("A justificativa é obrigatória e deve ter pelo menos 3 caracteres.");
      return;
    }

    setSubmittingAcao(true);
    setErroInvalidacao(null);

    try {
      const res = await fetch("/api/admin/avaliacoes-aulas", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          acao: "invalidar",
          avaliacaoId: modalInvalidar.id,
          justificativa: justificativaInvalidacao.trim(),
        }),
      });

      if (res.ok) {
        setModalInvalidar(null);
        setJustificativaInvalidacao("");
        await carregarDados();
      } else {
        const json = await res.json();
        setErroInvalidacao(json.error || "Erro ao invalidar avaliação.");
      }
    } catch (err: unknown) {
      setErroInvalidacao(err instanceof Error ? err.message : "Erro ao invalidar.");
    } finally {
      setSubmittingAcao(false);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12 animate-in fade-in duration-200">
      {/* Header Executivo */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            Avaliações Pós-Aula dos Alunos
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Acompanhamento da satisfação dos alunos, controle pedagógico e gestão de qualidade docente.
          </p>
        </div>

        <button
          type="button"
          onClick={carregarDados}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 transition shadow-xs self-start sm:self-auto"
        >
          <Clock className="w-3.5 h-3.5 text-slate-500" />
          <span>Atualizar dados</span>
        </button>
      </div>

      {/* CARDS DE RESUMO E INDICADORES EXECUTIVOS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {/* 1. Média Geral */}
        <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Média Geral
          </span>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-3xl font-black text-amber-600">
              {metricas.mediaGeral > 0 ? metricas.mediaGeral.toFixed(1) : "—"}
            </span>
            <span className="text-xs font-bold text-slate-400">/ 5.0</span>
          </div>
          <div className="mt-2 flex items-center gap-1 text-amber-400">
            {[1, 2, 3, 4, 5].map((i) => (
              <Star
                key={i}
                className={`w-3.5 h-3.5 ${
                  i <= Math.round(metricas.mediaGeral)
                    ? "fill-amber-400 text-amber-400"
                    : "fill-slate-100 text-slate-200"
                }`}
              />
            ))}
          </div>
        </div>

        {/* 2. Total Válidas */}
        <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Total Recebidas
          </span>
          <div className="mt-2">
            <span className="text-3xl font-black text-slate-900">
              {metricas.totalValidas}
            </span>
            <span className="text-[11px] text-slate-400 block mt-0.5">
              {metricas.total} registros no total
            </span>
          </div>
          <span className="text-[11px] font-semibold text-emerald-700">
            Alunos presentes
          </span>
        </div>

        {/* 3. Requer Atenção (Notas 1 e 2) */}
        <div className="bg-white rounded-3xl p-5 border border-rose-200 shadow-xs bg-gradient-to-br from-rose-50/50 to-white flex flex-col justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider text-rose-700 flex items-center gap-1">
            <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
            <span>Requer Atenção</span>
          </span>
          <div className="mt-2">
            <span className="text-3xl font-black text-rose-600">
              {metricas.totalRequerAtencao}
            </span>
            <span className="text-[11px] text-rose-800/80 block mt-0.5">
              Notas 1 ou 2 estrelas
            </span>
          </div>
          <span className="text-[11px] font-bold text-rose-700">
            Acompanhamento prioritário
          </span>
        </div>

        {/* 4. Analisadas */}
        <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Analisadas
          </span>
          <div className="mt-2">
            <span className="text-3xl font-black text-emerald-600">
              {metricas.totalAnalisadas}
            </span>
            <span className="text-[11px] text-slate-400 block mt-0.5">
              {metricas.totalPendentes} pendentes de análise
            </span>
          </div>
          <span className="text-[11px] font-semibold text-slate-600">
            Coordenação MTD
          </span>
        </div>

        {/* 5. Invalidadas */}
        <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs flex flex-col justify-between">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Invalidadas
          </span>
          <div className="mt-2">
            <span className="text-3xl font-black text-slate-500">
              {metricas.totalInvalidadas}
            </span>
            <span className="text-[11px] text-slate-400 block mt-0.5">
              Desconsideradas com justificativa
            </span>
          </div>
          <span className="text-[11px] font-semibold text-slate-500">
            Sem peso nas métricas
          </span>
        </div>
      </div>

      {/* DISTRIBUIÇÃO DAS NOTAS */}
      <div className="bg-white rounded-3xl p-5 sm:p-6 border border-slate-200/80 shadow-xs">
        <h2 className="text-sm font-black text-slate-900 mb-3 tracking-tight">
          Distribuição Geral de Satisfação (1 a 5 estrelas)
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
          {([5, 4, 3, 2, 1] as const).map((estrela) => {
            const count = metricas.distribuicao[estrela] || 0;
            const pct = metricas.totalValidas > 0 ? Math.round((count / metricas.totalValidas) * 100) : 0;
            const isAtencao = estrela <= 2;

            return (
              <div
                key={estrela}
                className={`p-3.5 rounded-2xl border ${
                  isAtencao
                    ? "border-rose-100 bg-rose-50/40"
                    : "border-slate-100 bg-slate-50/40"
                }`}
              >
                <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                  <span className="flex items-center gap-1">
                    <span>{estrela}</span>
                    <Star className={`w-3.5 h-3.5 ${isAtencao ? "text-rose-500 fill-rose-500" : "text-amber-500 fill-amber-400"}`} />
                  </span>
                  <span className={isAtencao ? "text-rose-700" : "text-slate-900"}>{count} ({pct}%)</span>
                </div>
                <div className="mt-2 h-2 rounded-full bg-slate-200/70 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      estrela >= 4
                        ? "bg-amber-400"
                        : estrela === 3
                        ? "bg-amber-300"
                        : "bg-rose-500"
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* FILTROS E BUSCA */}
      <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs space-y-4">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
          <Filter className="w-4 h-4 text-purple-600" />
          <span>Filtros de Avaliações</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          {/* Status */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Situação
            </label>
            <select
              value={filtroStatus}
              onChange={(e) => setFiltroStatus(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 p-2 text-xs text-slate-900 focus:border-purple-500 focus:outline-none"
            >
              <option value="todos">Todas as situações</option>
              <option value="requer_atencao">⚠️ Requer atenção (Notas 1 e 2)</option>
              <option value="pendente_analise">⏳ Pendente de análise</option>
              <option value="analisada">✅ Analisada</option>
              <option value="invalidada">🚫 Invalidada</option>
            </select>
          </div>

          {/* Nota */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Nota (Estrelas)
            </label>
            <select
              value={filtroNota}
              onChange={(e) => setFiltroNota(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 p-2 text-xs text-slate-900 focus:border-purple-500 focus:outline-none"
            >
              <option value="todas">Todas as notas</option>
              <option value="5">5 estrelas</option>
              <option value="4">4 estrelas</option>
              <option value="3">3 estrelas</option>
              <option value="2">2 estrelas</option>
              <option value="1">1 estrela</option>
            </select>
          </div>

          {/* Professor */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Professor
            </label>
            <select
              value={filtroProfessor}
              onChange={(e) => setFiltroProfessor(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 p-2 text-xs text-slate-900 focus:border-purple-500 focus:outline-none"
            >
              <option value="todos">Todos os professores</option>
              {professoresDisponiveis.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                </option>
              ))}
            </select>
          </div>

          {/* Turma */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Turma
            </label>
            <select
              value={filtroTurma}
              onChange={(e) => setFiltroTurma(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 p-2 text-xs text-slate-900 focus:border-purple-500 focus:outline-none"
            >
              <option value="todos">Todas as turmas</option>
              {turmasDisponiveis.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nome}
                </option>
              ))}
            </select>
          </div>

          {/* Comentário */}
          <div>
            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
              Comentário
            </label>
            <select
              value={filtroComentario}
              onChange={(e) => setFiltroComentario(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 p-2 text-xs text-slate-900 focus:border-purple-500 focus:outline-none"
            >
              <option value="todos">Todos</option>
              <option value="com">Com comentário</option>
              <option value="sem">Sem comentário</option>
            </select>
          </div>

          {/* Busca Textual */}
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
                placeholder="Aluno, prof, aula..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 pl-8 pr-2.5 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-purple-500 focus:outline-none"
              />
            </div>
          </div>
        </div>
      </div>

      {/* LISTAGEM DETALHADA DAS AVALIAÇÕES */}
      <div className="space-y-3">
        {loading ? (
          <div className="flex flex-col items-center justify-center min-h-[250px] gap-2 bg-white rounded-3xl border border-slate-200 p-12">
            <div className="h-8 w-8 animate-spin rounded-full border-4 border-purple-600 border-t-transparent" />
            <p className="text-xs text-slate-500">Carregando avaliações dos alunos...</p>
          </div>
        ) : avaliacoesFiltradas.length > 0 ? (
          avaliacoesFiltradas.map((av) => {
            const isAtencao = av.nota <= 2 || av.status === "requer_atencao";
            const isInvalidada = av.status === "invalidada";
            const isAnalisada = av.status === "analisada";

            return (
              <div
                key={av.id}
                className={`bg-white rounded-3xl p-5 sm:p-6 border shadow-xs space-y-4 transition-all ${
                  isInvalidada
                    ? "border-slate-200 opacity-60 bg-slate-50/50"
                    : isAtencao
                    ? "border-rose-300 ring-1 ring-rose-200/50"
                    : "border-slate-200/80 hover:border-purple-200"
                }`}
              >
                {/* Linha 1: Aluno, Professor, Turma e Nota */}
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-100">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-extrabold text-sm text-slate-900">
                        {av.alunoNome}
                      </span>
                      <span className="text-xs text-slate-400">({av.alunoEmail})</span>

                      {/* Tag Requer Atenção */}
                      {isAtencao && !isInvalidada && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black bg-rose-100 text-rose-800 border border-rose-200">
                          <AlertTriangle className="w-3 h-3 text-rose-600" />
                          Requer atenção
                        </span>
                      )}

                      {/* Tag Analisada */}
                      {isAnalisada && !isInvalidada && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          Analisada
                        </span>
                      )}

                      {/* Tag Invalidada */}
                      {isInvalidada && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-200 text-slate-700">
                          <Ban className="w-3 h-3" />
                          Invalidada
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                      <span>Docente: <strong className="text-slate-700">{av.professorNome}</strong></span>
                      <span>•</span>
                      <span>Turma: <strong className="text-slate-700">{av.turmaNome}</strong></span>
                      <span>•</span>
                      <span>Aula: <strong className="text-slate-700">{av.aulaTitulo}</strong></span>
                      {av.aulaData && <span>({av.aulaData})</span>}
                    </p>
                  </div>

                  {/* Nota com Estrelas */}
                  <div className="flex items-center gap-3 self-start md:self-auto">
                    <div
                      className={`flex items-center gap-1 px-3 py-1.5 rounded-2xl border font-black text-xs ${
                        isAtencao
                          ? "bg-rose-50 border-rose-200 text-rose-900"
                          : "bg-amber-50 border-amber-200 text-amber-950"
                      }`}
                    >
                      <Star className={`w-4 h-4 ${isAtencao ? "text-rose-500 fill-rose-500" : "text-amber-500 fill-amber-400"}`} />
                      <span>{av.nota} de 5 estrelas</span>
                    </div>

                    <span className="text-[11px] text-slate-400">
                      {new Date(av.createdAt).toLocaleDateString("pt-BR")}
                    </span>
                  </div>
                </div>

                {/* Linha 2: Comentário do Aluno (se houver) */}
                {av.comentario && (
                  <div className="bg-slate-50/80 p-3.5 rounded-2xl border border-slate-100 text-xs text-slate-800 space-y-1">
                    <div className="flex items-center gap-1.5 font-bold text-slate-700">
                      <MessageSquare className="w-3.5 h-3.5 text-slate-400" />
                      <span>Comentário do Aluno:</span>
                    </div>
                    <p className="italic leading-relaxed pl-5 text-slate-700">
                      &ldquo;{av.comentario}&rdquo;
                    </p>
                  </div>
                )}

                {/* Linha 3: Observações Internas da Coordenação (se houver) */}
                {av.observacaoInterna && (
                  <div className="bg-purple-50/60 p-3.5 rounded-2xl border border-purple-100 text-xs text-purple-950 space-y-1">
                    <div className="flex items-center gap-1.5 font-bold text-purple-900">
                      <FileEdit className="w-3.5 h-3.5 text-purple-600" />
                      <span>Observação Interna da Coordenação:</span>
                    </div>
                    <p className="pl-5 text-purple-900/90 leading-relaxed">
                      {av.observacaoInterna}
                    </p>
                  </div>
                )}

                {/* Linha 4: Justificativa de Invalidação (se invalidada) */}
                {isInvalidada && av.justificativaInvalidacao && (
                  <div className="bg-rose-50/60 p-3.5 rounded-2xl border border-rose-100 text-xs text-rose-950 space-y-1">
                    <div className="flex items-center gap-1.5 font-bold text-rose-900">
                      <Ban className="w-3.5 h-3.5 text-rose-600" />
                      <span>Justificativa de Invalidação:</span>
                    </div>
                    <p className="pl-5 text-rose-900/90 leading-relaxed">
                      {av.justificativaInvalidacao}
                    </p>
                  </div>
                )}

                {/* Linha 5: Ações do Administrador */}
                <div className="flex items-center justify-end gap-2 pt-2">
                  {!isInvalidada && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setModalAnalisar(av);
                          setObservacaoInterna(av.observacaoInterna || "");
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 transition"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-slate-600" />
                        <span>{isAnalisada ? "Editar análise" : "Marcar como analisada"}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setModalInvalidar(av);
                          setJustificativaInvalidacao("");
                          setErroInvalidacao(null);
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 transition"
                      >
                        <Ban className="w-3.5 h-3.5 text-rose-600" />
                        <span>Invalidar</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })
        ) : (
          <div className="bg-white rounded-3xl p-12 text-center border border-slate-200">
            <Star className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <h3 className="text-sm font-bold text-slate-800">
              Nenhuma avaliação encontrada com os filtros selecionados
            </h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
              Ajuste os filtros de situação, nota ou docente para inspecionar os registros.
            </p>
          </div>
        )}
      </div>

      {/* MODAL 1: MARCAR COMO ANALISADA & OBSERVAÇÃO INTERNA */}
      {modalAnalisar && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="relative w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-start justify-between pb-3 border-b border-slate-100">
              <div>
                <h3 className="text-base font-black text-slate-900">
                  Marcar Avaliação como Analisada
                </h3>
                <p className="text-xs text-slate-500">
                  Aluno: {modalAnalisar.alunoNome} • Aula: {modalAnalisar.aulaTitulo}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalAnalisar(null)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700">
                Observação interna pedagógica (opcional)
              </label>
              <textarea
                rows={4}
                value={observacaoInterna}
                onChange={(e) => setObservacaoInterna(e.target.value)}
                placeholder="Ex: Alinhado feedback com o professor em reunião pedagógica..."
                className="w-full rounded-2xl border border-slate-200 p-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-purple-500 focus:outline-none focus:ring-1 focus:ring-purple-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setModalAnalisar(null)}
                disabled={submittingAcao}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmarAnalisada}
                disabled={submittingAcao}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 transition"
              >
                {submittingAcao ? "Salvando..." : "Confirmar Análise"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 2: INVALIDAR AVALIAÇÃO COM JUSTIFICATIVA OBRIGATÓRIA */}
      {modalInvalidar && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="relative w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl border border-rose-200 space-y-4">
            <div className="flex items-start justify-between pb-3 border-b border-rose-100">
              <div>
                <h3 className="text-base font-black text-rose-900 flex items-center gap-1.5">
                  <ShieldAlert className="w-5 h-5 text-rose-600" />
                  <span>Invalidar Avaliação</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Aluno: {modalInvalidar.alunoNome} • Nota: {modalInvalidar.nota}★
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalInvalidar(null)}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="bg-amber-50 p-3 rounded-2xl border border-amber-200 text-xs text-amber-900 leading-relaxed">
              <strong>Importante:</strong> Esta ação remove o peso da avaliação nas métricas do docente e mantém o registro histórico preservado para conformidade e auditoria interna (sem exclusão física).
            </div>

            {erroInvalidacao && (
              <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800">
                {erroInvalidacao}
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-slate-700">
                Justificativa da invalidação <span className="text-rose-600">*</span> (mínimo 3 caracteres)
              </label>
              <textarea
                rows={3}
                value={justificativaInvalidacao}
                onChange={(e) => setJustificativaInvalidacao(e.target.value)}
                placeholder="Informe o motivo formal da invalidação..."
                className="w-full rounded-2xl border border-slate-200 p-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-rose-500 focus:outline-none focus:ring-1 focus:ring-rose-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setModalInvalidar(null)}
                disabled={submittingAcao}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmarInvalidacao}
                disabled={submittingAcao || !justificativaInvalidacao.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 transition disabled:opacity-50"
              >
                {submittingAcao ? "Invalidando..." : "Confirmar Invalidação"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
