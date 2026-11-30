"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import Link from "next/link";
import {
  BookOpen,
  Search,
  Headphones,
  CheckCircle2,
  Clock,
  ArrowRight,
  Sparkles,
  History,
  AlertTriangle,
  PlayCircle,
  Users,
  User,
  RotateCcw,
} from "lucide-react";
import {
  atividadeInterativaRepository,
  AtividadeAlunoResumo,
} from "@/data/atividadeInterativaRepository";

const NIVEIS_CEFR = ["Todos", "A1", "A2", "B1", "B2", "C1", "C2"] as const;

const CATEGORIAS_PADRAO = [
  "Todas",
  "Cotidiano",
  "Viagens",
  "Negócios",
  "Conversação",
  "Vocabulário",
  "Compreensão de texto",
  "Compreensão auditiva",
  "Pronúncia",
  "Cultura",
  "Preparação profissional",
] as const;

export default function AlunoAtividadesBibliotecaPage() {
  const [atividades, setAtividades] = useState<AtividadeAlunoResumo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filtros
  const [busca, setBusca] = useState("");
  const [filtroNivel, setFiltroNivel] = useState<string>("Todos");
  const [filtroCategoria, setFiltroCategoria] = useState<string>("Todas");
  const [filtroSituacao, setFiltroSituacao] = useState<"todas" | "pendentes" | "concluidas">("todas");
  const [abaDestino, setAbaDestino] = useState<"todas" | "recomendadas" | "turma" | "individuais">("todas");

  const carregarDados = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await atividadeInterativaRepository.listarParaAluno();
      setAtividades(data);
    } catch (err: unknown) {
      console.error("Erro ao carregar atividades:", err);
      setError("Não foi possível carregar as atividades. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    carregarDados();
  }, [carregarDados]);

  // Identifica se há alguma tentativa ativa em andamento para destaque imediato
  const tentativaEmAndamento = useMemo(() => {
    return atividades.find((a) => a.statusAluno === "em_andamento" && a.tentativaAtivaId);
  }, [atividades]);

  // Atividade recomendada pedagógica (primeira pendente do nível mais próximo ou destacada)
  const atividadeRecomendada = useMemo(() => {
    const pendentes = atividades.filter((a) => a.statusAluno === "pendente");
    return pendentes[0] || atividades[0] || null;
  }, [atividades]);

  // Estatísticas gerais para o resumo
  const metricas = useMemo(() => {
    const total = atividades.length;
    const concluidas = atividades.filter((a) => a.statusAluno === "concluida").length;
    const pendentes = atividades.filter((a) => a.statusAluno !== "concluida").length;
    const somaNotas = atividades
      .filter((a) => a.statusAluno === "concluida")
      .reduce((acc, curr) => acc + curr.melhorNota, 0);
    const media = concluidas > 0 ? (somaNotas / concluidas).toFixed(1) : "—";

    return { total, concluidas, pendentes, media };
  }, [atividades]);

  // Filtragem da lista
  const atividadesFiltradas = useMemo(() => {
    return atividades.filter((atv) => {
      // 1. Busca por título ou tema
      if (busca.trim()) {
        const termo = busca.toLowerCase();
        const matchTitulo = atv.titulo.toLowerCase().includes(termo);
        const matchDesc = atv.descricao.toLowerCase().includes(termo);
        const matchCat = atv.categoria.toLowerCase().includes(termo);
        if (!matchTitulo && !matchDesc && !matchCat) return false;
      }

      // 2. Filtro por nível
      if (filtroNivel !== "Todos" && atv.nivel !== filtroNivel) {
        return false;
      }

      // 3. Filtro por categoria
      if (filtroCategoria !== "Todas" && atv.categoria.toLowerCase() !== filtroCategoria.toLowerCase()) {
        return false;
      }

      // 4. Filtro por situação
      if (filtroSituacao === "pendentes" && atv.statusAluno === "concluida") {
        return false;
      }
      if (filtroSituacao === "concluidas" && atv.statusAluno !== "concluida") {
        return false;
      }

      // 5. Aba de destino
      if (abaDestino === "recomendadas") {
        return atv.id === atividadeRecomendada?.id;
      }
      if (abaDestino === "turma" && atv.destinoTipo !== "turma") {
        return false;
      }
      if (abaDestino === "individuais" && atv.destinoTipo !== "aluno") {
        return false;
      }

      return true;
    });
  }, [atividades, busca, filtroNivel, filtroCategoria, filtroSituacao, abaDestino, atividadeRecomendada]);

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12 animate-in fade-in duration-200">
      {/* Link de acessibilidade: pular para o conteúdo principal */}
      <a
        href="#conteudo-atividades"
        className="sr-only focus:not-sr-only focus:absolute focus:p-4 focus:bg-primary focus:text-primary-foreground focus:z-50 focus:rounded-md focus:shadow-lg"
      >
        Pular para o conteúdo principal
      </a>

      {/* Cabeçalho da Biblioteca */}
      <div className="bg-card border border-border rounded-xl p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="p-1.5 bg-primary/10 text-primary rounded-md">
                <BookOpen className="w-5 h-5" aria-hidden="true" />
              </span>
              <h1 className="text-2xl font-bold tracking-tight text-foreground">
                Biblioteca de Atividades Interativas
              </h1>
            </div>
            <p className="text-sm text-muted-foreground">
              Pratique compreensão textual, escuta, gramática e vocabulário contextual com correção imediata.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/aluno/atividades/historico"
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium border border-border rounded-lg bg-card hover:bg-muted transition-colors text-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 min-h-[44px]"
            >
              <History className="w-4 h-4 text-primary" aria-hidden="true" />
              Histórico de Tentativas
            </Link>
          </div>
        </div>

        {/* Alerta Pedagógico Obrigatório sobre Níveis CEFR */}
        <div
          role="note"
          className="mt-4 p-3 bg-amber-500/10 border border-amber-500/30 rounded-lg flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200"
        >
          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            <strong>Aviso Pedagógico:</strong> Os níveis apresentados são referências pedagógicas operacionais e não representam certificação CEFR oficial.
          </span>
        </div>

        {/* Barra de Métricas Rápidas */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-4 pt-4 border-t border-border/60">
          <div className="p-3 bg-muted/40 rounded-lg">
            <span className="text-xs text-muted-foreground block">Total de Atividades</span>
            <span className="text-xl font-bold text-foreground">{metricas.total}</span>
          </div>
          <div className="p-3 bg-muted/40 rounded-lg">
            <span className="text-xs text-muted-foreground block">Pendentes</span>
            <span className="text-xl font-bold text-amber-600 dark:text-amber-400">{metricas.pendentes}</span>
          </div>
          <div className="p-3 bg-muted/40 rounded-lg">
            <span className="text-xs text-muted-foreground block">Concluídas</span>
            <span className="text-xl font-bold text-emerald-600 dark:text-emerald-400">{metricas.concluidas}</span>
          </div>
          <div className="p-3 bg-muted/40 rounded-lg">
            <span className="text-xs text-muted-foreground block">Média de Desempenho</span>
            <span className="text-xl font-bold text-primary">{metricas.media}</span>
          </div>
        </div>
      </div>

      {/* Banner de Continuação de Tentativa em Andamento */}
      {tentativaEmAndamento && (
        <div
          role="alert"
          aria-live="polite"
          className="bg-primary/10 border-2 border-primary/40 rounded-xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-sm"
        >
          <div className="flex items-center gap-3">
            <span className="p-2 bg-primary text-primary-foreground rounded-full animate-pulse">
              <RotateCcw className="w-5 h-5" aria-hidden="true" />
            </span>
            <div>
              <span className="text-xs uppercase tracking-wider font-semibold text-primary block">
                Tentativa em Andamento
              </span>
              <h3 className="text-base font-bold text-foreground">
                {tentativaEmAndamento.titulo}
              </h3>
              <p className="text-xs text-muted-foreground">
                Você tem respostas salvas. Clique para continuar de onde parou.
              </p>
            </div>
          </div>
          <Link
            href={`/aluno/atividades/${tentativaEmAndamento.id}/realizar`}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-primary text-primary-foreground font-semibold rounded-lg hover:bg-primary/90 transition-colors shadow-sm focus:outline-none focus:ring-2 focus:ring-primary focus:ring-offset-2 min-h-[44px] shrink-0 w-full sm:w-auto"
          >
            Continuar Atividade
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </Link>
        </div>
      )}

      {/* Abas e Filtros */}
      <div id="conteudo-atividades" className="space-y-4">
        {/* Abas Superiores de Destino */}
        <div className="flex border-b border-border gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Filtro de Destino">
          <button
            role="tab"
            aria-selected={abaDestino === "todas"}
            onClick={() => setAbaDestino("todas")}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap min-h-[44px] ${
              abaDestino === "todas"
                ? "border-primary text-primary font-bold"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            Todas as Atividades ({atividades.length})
          </button>
          <button
            role="tab"
            aria-selected={abaDestino === "recomendadas"}
            onClick={() => setAbaDestino("recomendadas")}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap min-h-[44px] flex items-center gap-1.5 ${
              abaDestino === "recomendadas"
                ? "border-primary text-primary font-bold"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <Sparkles className="w-4 h-4 text-amber-500" aria-hidden="true" />
            Recomendadas para Você
          </button>
          <button
            role="tab"
            aria-selected={abaDestino === "turma"}
            onClick={() => setAbaDestino("turma")}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap min-h-[44px] flex items-center gap-1.5 ${
              abaDestino === "turma"
                ? "border-primary text-primary font-bold"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <Users className="w-4 h-4" aria-hidden="true" />
            Da Minha Turma
          </button>
          <button
            role="tab"
            aria-selected={abaDestino === "individuais"}
            onClick={() => setAbaDestino("individuais")}
            className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap min-h-[44px] flex items-center gap-1.5 ${
              abaDestino === "individuais"
                ? "border-primary text-primary font-bold"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            <User className="w-4 h-4" aria-hidden="true" />
            Atribuídas a Mim
          </button>
        </div>

        {/* Controles de Busca e Filtros Secundários */}
        <div className="bg-card border border-border rounded-xl p-4 shadow-sm space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            {/* Campo de Busca */}
            <div className="md:col-span-5 relative">
              <label htmlFor="busca-atividades" className="sr-only">
                Buscar por título, tema ou palavra-chave
              </label>
              <Search className="w-4 h-4 absolute left-3.5 top-3.5 text-muted-foreground" aria-hidden="true" />
              <input
                id="busca-atividades"
                type="text"
                placeholder="Buscar por título, tema ou palavra-chave..."
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
                className="w-full pl-10 pr-4 py-2 text-sm bg-background border border-input rounded-lg focus:outline-none focus:ring-2 focus:ring-primary min-h-[44px]"
              />
            </div>

            {/* Filtro de Nível */}
            <div className="md:col-span-2">
              <label htmlFor="select-nivel" className="sr-only">
                Filtrar por Nível
              </label>
              <select
                id="select-nivel"
                value={filtroNivel}
                onChange={(e) => setFiltroNivel(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-background border border-input rounded-lg focus:outline-none focus:ring-2 focus:ring-primary min-h-[44px]"
              >
                {NIVEIS_CEFR.map((n) => (
                  <option key={n} value={n}>
                    {n === "Todos" ? "Todos os Níveis" : `Nível ${n}`}
                  </option>
                ))}
              </select>
            </div>

            {/* Filtro de Categoria */}
            <div className="md:col-span-3">
              <label htmlFor="select-categoria" className="sr-only">
                Filtrar por Categoria
              </label>
              <select
                id="select-categoria"
                value={filtroCategoria}
                onChange={(e) => setFiltroCategoria(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-background border border-input rounded-lg focus:outline-none focus:ring-2 focus:ring-primary min-h-[44px]"
              >
                {CATEGORIAS_PADRAO.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat === "Todas" ? "Todas as Categorias" : cat}
                  </option>
                ))}
              </select>
            </div>

            {/* Filtro de Situação */}
            <div className="md:col-span-2">
              <label htmlFor="select-situacao" className="sr-only">
                Situação
              </label>
              <select
                id="select-situacao"
                value={filtroSituacao}
                onChange={(e) => setFiltroSituacao(e.target.value as "todas" | "pendentes" | "concluidas")}
                className="w-full px-3 py-2 text-sm bg-background border border-input rounded-lg focus:outline-none focus:ring-2 focus:ring-primary min-h-[44px]"
              >
                <option value="todas">Todas Situações</option>
                <option value="pendentes">Pendentes</option>
                <option value="concluidas">Concluídas</option>
              </select>
            </div>
          </div>
        </div>

        {/* Lista de Atividades */}
        {loading ? (
          <div className="p-12 text-center text-muted-foreground bg-card border border-border rounded-xl">
            <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-3" />
            <p className="text-sm">Carregando atividades da biblioteca...</p>
          </div>
        ) : error ? (
          <div role="alert" className="p-8 text-center bg-destructive/10 border border-destructive/20 rounded-xl text-destructive">
            <p className="font-semibold mb-2">{error}</p>
            <button
              onClick={carregarDados}
              className="px-4 py-2 bg-destructive text-destructive-foreground rounded-lg text-sm font-medium hover:bg-destructive/90 min-h-[44px]"
            >
              Tentar novamente
            </button>
          </div>
        ) : atividadesFiltradas.length === 0 ? (
          <div className="p-12 text-center bg-card border border-border rounded-xl text-muted-foreground space-y-3">
            <BookOpen className="w-10 h-10 mx-auto text-muted-foreground/50" aria-hidden="true" />
            <h3 className="text-base font-semibold text-foreground">Nenhuma atividade encontrada</h3>
            <p className="text-sm max-w-md mx-auto">
              Nenhuma atividade corresponde aos filtros selecionados. Tente ajustar os termos de busca ou filtros.
            </p>
            <button
              onClick={() => {
                setBusca("");
                setFiltroNivel("Todos");
                setFiltroCategoria("Todas");
                setFiltroSituacao("todas");
                setAbaDestino("todas");
              }}
              className="px-4 py-2 border border-border rounded-lg text-sm font-medium hover:bg-muted min-h-[44px]"
            >
              Limpar todos os filtros
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4" aria-live="polite">
            {atividadesFiltradas.map((atv) => {
              const isConcluida = atv.statusAluno === "concluida";
              const isEmAndamento = atv.statusAluno === "em_andamento";

              return (
                <div
                  key={atv.id}
                  className="bg-card border border-border rounded-xl overflow-hidden hover:border-primary/50 transition-all flex flex-col justify-between shadow-sm group"
                >
                  <div className="p-5 space-y-3">
                    {/* Linha superior: Nível, Categoria e Destino */}
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-1.5">
                        <span className="px-2.5 py-0.5 text-xs font-bold rounded-md bg-primary/10 text-primary border border-primary/20">
                          {atv.nivel}
                        </span>
                        <span className="px-2 py-0.5 text-xs rounded-md bg-muted text-muted-foreground font-medium">
                          {atv.categoria}
                        </span>
                      </div>

                      {atv.destinoTipo === "turma" && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-blue-600 dark:text-blue-400 bg-blue-500/10 px-2 py-0.5 rounded-full font-medium">
                          <Users className="w-3 h-3" aria-hidden="true" />
                          Turma
                        </span>
                      )}
                      {atv.destinoTipo === "aluno" && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-purple-600 dark:text-purple-400 bg-purple-500/10 px-2 py-0.5 rounded-full font-medium">
                          <User className="w-3 h-3" aria-hidden="true" />
                          Individual
                        </span>
                      )}
                    </div>

                    {/* Título e Descrição */}
                    <div>
                      <h3 className="font-bold text-base text-foreground group-hover:text-primary transition-colors line-clamp-2">
                        {atv.titulo}
                      </h3>
                      {atv.descricao && (
                        <p className="text-xs text-muted-foreground line-clamp-2 mt-1">
                          {atv.descricao}
                        </p>
                      )}
                    </div>

                    {/* Metadados: Duração, Áudio, Questões */}
                    <div className="flex items-center gap-3 text-xs text-muted-foreground pt-1">
                      <span className="flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                        ~{atv.tempoEstimadoMinutos || 15} min
                      </span>
                      {atv.audioUrl ? (
                        <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                          <Headphones className="w-3.5 h-3.5" aria-hidden="true" />
                          Com Áudio
                        </span>
                      ) : (
                        <span className="text-muted-foreground/70">
                          Sem Áudio
                        </span>
                      )}
                      <span>
                        {atv.questoes?.length || 0} questões
                      </span>
                    </div>

                    {/* Situação do Aluno */}
                    <div className="pt-2 border-t border-border/40 flex items-center justify-between text-xs">
                      {isConcluida ? (
                        <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                          <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                          Melhor Nota: {atv.melhorNota.toFixed(1)} / 10
                        </span>
                      ) : isEmAndamento ? (
                        <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-medium">
                          <RotateCcw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                          Em andamento
                        </span>
                      ) : (
                        <span className="text-muted-foreground">
                          Não iniciada
                        </span>
                      )}

                      <span className="text-muted-foreground">
                        Tentativas: {atv.tentativasRealizadas}/{atv.limiteTentativas + atv.tentativasExtras}
                      </span>
                    </div>
                  </div>

                  {/* Ação do Card */}
                  <div className="p-4 bg-muted/20 border-t border-border flex items-center justify-between">
                    <Link
                      href={`/aluno/atividades/${atv.id}`}
                      className="text-xs font-semibold text-primary hover:underline focus:outline-none focus:ring-1 focus:ring-primary rounded p-1"
                    >
                      Ver detalhes
                    </Link>

                    <Link
                      href={
                        isEmAndamento
                          ? `/aluno/atividades/${atv.id}/realizar`
                          : atv.tentativasRestantes > 0
                          ? `/aluno/atividades/${atv.id}`
                          : `/aluno/atividades/${atv.id}`
                      }
                      className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors min-h-[44px] ${
                        isEmAndamento
                          ? "bg-amber-600 hover:bg-amber-700 text-white"
                          : isConcluida
                          ? "bg-muted text-foreground hover:bg-muted/80"
                          : "bg-primary hover:bg-primary/90 text-primary-foreground shadow-sm"
                      }`}
                    >
                      {isEmAndamento ? (
                        <>
                          Continuar
                          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </>
                      ) : isConcluida ? (
                        <>
                          Revisar
                          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </>
                      ) : (
                        <>
                          Praticar
                          <PlayCircle className="w-3.5 h-3.5" aria-hidden="true" />
                        </>
                      )}
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
