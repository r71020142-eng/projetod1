"use client";

import React, { useState, useEffect, useMemo, useCallback } from "react";
import Link from "next/link";
import {
  BookOpen,
  Search,
  Headphones,
  CheckCircle2,
  CircleDashed,
  Clock,
  ChevronRight,
  Flame,
  History,
  RotateCcw,
  Users,
  User,
  Sparkles,
} from "lucide-react";
import {
  atividadeInterativaRepository,
  AtividadeAlunoResumo,
} from "@/data/atividadeInterativaRepository";

const NIVEIS_CEFR = ["Todos", "A1", "A2", "B1", "B2", "C1", "C2"] as const;
const ORDEM_NIVEIS: Record<string, number> = {
  A1: 1,
  A2: 2,
  B1: 3,
  B2: 4,
  C1: 5,
  C2: 6,
};

type ModoOrdenacao = "nivel" | "categoria" | "recentes" | "audio";
type TrilhaBiblioteca = "todas" | "grammar" | "leitura";

function isGrammarAtividade(atv: AtividadeAlunoResumo): boolean {
  return (
    atv.tipo === "multipla_escolha" ||
    atv.categoria.toLowerCase().includes("grammar") ||
    atv.categoria.toLowerCase().includes("gramática")
  );
}

function getActivityHref(atv: AtividadeAlunoResumo): string {
  if (atv.tentativasRestantes > 0) {
    return `/aluno/atividades/${atv.id}/realizar`;
  }
  return `/aluno/atividades/${atv.id}`;
}

function ActivityRowCard({
  atv,
  highlightFlame = false,
}: {
  atv: AtividadeAlunoResumo;
  highlightFlame?: boolean;
}) {
  const isConcluida = atv.statusAluno === "concluida";
  const isEmAndamento = atv.statusAluno === "em_andamento";

  return (
    <Link
      href={getActivityHref(atv)}
      className="group relative flex flex-col justify-between gap-3 rounded-2xl border border-[#EAE5DC] bg-white p-4 sm:p-5 transition-all hover:border-[#D5CEC2] hover:shadow-[0_6px_20px_-8px_rgba(7,22,47,0.12)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E14D43] focus-visible:ring-offset-2 active:scale-[0.995]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          <h3 className="text-[15px] sm:text-base font-bold text-[#14171F] group-hover:text-[#C83D34] transition-colors line-clamp-1">
            {atv.titulo}
          </h3>
          <p className="text-xs sm:text-[13px] text-[#666C77] line-clamp-1">
            {atv.descricao || atv.categoria}
          </p>
        </div>

        {(highlightFlame || Boolean(atv.audioUrl) || isGrammarAtividade(atv)) && (
          <span
            className="w-7 h-7 rounded-full bg-[#FAF2DD] border border-[#EFE2BE] text-[#C58A28] flex items-center justify-center shrink-0"
            title={
              atv.audioUrl
                ? "Inclui narração em áudio"
                : isGrammarAtividade(atv)
                ? "Exercício interativo de Grammar"
                : "Atividade recomendada"
            }
            aria-hidden="true"
          >
            {atv.audioUrl ? (
              <Headphones className="w-3.5 h-3.5" />
            ) : isGrammarAtividade(atv) ? (
              <Sparkles className="w-3.5 h-3.5" />
            ) : (
              <Flame className="w-3.5 h-3.5" />
            )}
          </span>
        )}
      </div>

      <div className="flex items-center justify-between gap-2 pt-1">
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="inline-flex items-center rounded-full border border-[#E5E0D7] bg-[#FAF9F6] px-2.5 py-0.5 text-[11px] font-bold text-[#353A44]">
            {atv.nivel}
          </span>

          {isConcluida ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
              <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
              Concluída ({atv.melhorNota.toFixed(1)})
            </span>
          ) : isEmAndamento ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
              <Clock className="w-3 h-3" aria-hidden="true" />
              Em andamento
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#E5E0D7] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#555B66]">
              <CircleDashed className="w-3 h-3 text-[#8E939D]" aria-hidden="true" />
              Não iniciada
            </span>
          )}

          {atv.questoes?.length > 0 && (
            <span className="text-[11px] text-[#7D838E] font-medium pl-0.5">
              {atv.questoes.length} {atv.questoes.length === 1 ? "questão" : "questões"}
            </span>
          )}

          {atv.destinoTipo === "turma" && (
            <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
              <Users className="w-2.5 h-2.5" aria-hidden="true" />
              Turma
            </span>
          )}

          {atv.destinoTipo === "aluno" && (
            <span className="inline-flex items-center gap-1 rounded-full bg-purple-50 px-2 py-0.5 text-[10px] font-semibold text-purple-700">
              <User className="w-2.5 h-2.5" aria-hidden="true" />
              Individual
            </span>
          )}
        </div>

        <ChevronRight
          className="w-4 h-4 text-[#E14D43] group-hover:translate-x-0.5 transition-transform shrink-0"
          aria-hidden="true"
        />
      </div>
    </Link>
  );
}

export default function AlunoAtividadesBibliotecaPage() {
  const [atividades, setAtividades] = useState<AtividadeAlunoResumo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filtros e ordenação
  const [busca, setBusca] = useState("");
  const [trilha, setTrilha] = useState<TrilhaBiblioteca>("todas");
  const [filtroNivel, setFiltroNivel] = useState<string>("Todos");
  const [filtroSituacao, setFiltroSituacao] = useState<"todas" | "pendentes" | "concluidas">("todas");
  const [abaDestino, setAbaDestino] = useState<"todas" | "turma" | "individuais">("todas");
  const [ordenacao, setOrdenacao] = useState<ModoOrdenacao>("nivel");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const cat = new URLSearchParams(window.location.search).get("categoria")?.toLowerCase();
    if (cat === "grammar" || cat === "gramatica") {
      setTrilha("grammar");
    } else if (cat === "leitura" || cat === "reading") {
      setTrilha("leitura");
    }
  }, []);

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

  const tentativaEmAndamento = useMemo(() => {
    return atividades.find((a) => a.statusAluno === "em_andamento" && a.tentativaAtivaId);
  }, [atividades]);

  // Destaques iniciais ("Comece com estes textos") ordenados do mais acessível ao avançado
  const atividadesDestaque = useMemo(() => {
    const ordenadas = [...atividades].sort((a, b) => {
      if (a.statusAluno === "em_andamento" && b.statusAluno !== "em_andamento") return -1;
      if (b.statusAluno === "em_andamento" && a.statusAluno !== "em_andamento") return 1;
      if (a.statusAluno === "pendente" && b.statusAluno === "concluida") return -1;
      if (b.statusAluno === "pendente" && a.statusAluno === "concluida") return 1;
      return (ORDEM_NIVEIS[a.nivel] ?? 99) - (ORDEM_NIVEIS[b.nivel] ?? 99);
    });
    return ordenadas.slice(0, 6);
  }, [atividades]);

  const atividadesDaTrilha = useMemo(() => {
    if (trilha === "grammar") return atividades.filter(isGrammarAtividade);
    if (trilha === "leitura") return atividades.filter((a) => !isGrammarAtividade(a));
    return atividades;
  }, [atividades, trilha]);

  // Contadores por nível CEFR para as pílulas (respeitando a trilha selecionada)
  const contagemNiveis = useMemo(() => {
    const mapa: Record<string, number> = { A1: 0, A2: 0, B1: 0, B2: 0, C1: 0, C2: 0 };
    for (const atv of atividadesDaTrilha) {
      if (mapa[atv.nivel] !== undefined) {
        mapa[atv.nivel] += 1;
      }
    }
    return mapa;
  }, [atividadesDaTrilha]);

  const atividadesFiltradas = useMemo(() => {
    const base = atividadesDaTrilha.filter((atv) => {
      if (busca.trim()) {
        const termo = busca.toLowerCase();
        const matchTitulo = atv.titulo.toLowerCase().includes(termo);
        const matchDesc = atv.descricao.toLowerCase().includes(termo);
        const matchCat = atv.categoria.toLowerCase().includes(termo);
        if (!matchTitulo && !matchDesc && !matchCat) return false;
      }

      if (filtroNivel !== "Todos" && atv.nivel !== filtroNivel) {
        return false;
      }

      if (filtroSituacao === "pendentes" && atv.statusAluno === "concluida") {
        return false;
      }
      if (filtroSituacao === "concluidas" && atv.statusAluno !== "concluida") {
        return false;
      }

      if (abaDestino === "turma" && atv.destinoTipo !== "turma") {
        return false;
      }
      if (abaDestino === "individuais" && atv.destinoTipo !== "aluno") {
        return false;
      }

      if (ordenacao === "audio" && !atv.audioUrl) {
        return false;
      }

      return true;
    });

    return [...base].sort((a, b) => {
      if (ordenacao === "nivel") {
        const diff = (ORDEM_NIVEIS[a.nivel] ?? 99) - (ORDEM_NIVEIS[b.nivel] ?? 99);
        return diff !== 0 ? diff : a.titulo.localeCompare(b.titulo, "pt-BR");
      }
      if (ordenacao === "categoria") {
        const diff = a.categoria.localeCompare(b.categoria, "pt-BR");
        return diff !== 0 ? diff : a.titulo.localeCompare(b.titulo, "pt-BR");
      }
      if (ordenacao === "recentes") {
        const da = a.dataPublicacao ? new Date(a.dataPublicacao).getTime() : 0;
        const db = b.dataPublicacao ? new Date(b.dataPublicacao).getTime() : 0;
        return db - da;
      }
      // audio: áudio primeiro, depois nível
      const audioDiff = (b.audioUrl ? 1 : 0) - (a.audioUrl ? 1 : 0);
      return audioDiff !== 0 ? audioDiff : (ORDEM_NIVEIS[a.nivel] ?? 99) - (ORDEM_NIVEIS[b.nivel] ?? 99);
    });
  }, [atividadesDaTrilha, busca, filtroNivel, filtroSituacao, abaDestino, ordenacao]);

  return (
    <div className="space-y-8 max-w-5xl mx-auto pb-12 animate-in fade-in duration-200">
      <a
        href="#conteudo-atividades"
        className="sr-only focus:not-sr-only focus:absolute focus:p-4 focus:bg-[#E14D43] focus:text-white focus:z-50 focus:rounded-md focus:shadow-lg"
      >
        Pular para a biblioteca de textos e atividades
      </a>

      {/* Seção 1: Comece com estes textos (Destaque visual estilo referência) */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
          <div className="space-y-1 max-w-2xl">
            <h1 className="text-2xl sm:text-[26px] font-extrabold tracking-tight text-[#14171F]">
              Comece por estes textos
            </h1>
            <p className="text-xs sm:text-sm text-[#616773] leading-relaxed">
              Textos e atividades do básico ao avançado — escolha uma prática com leitura, áudio e questões para treinar hoje.
            </p>
          </div>

          <Link
            href="/aluno/atividades/historico"
            className="inline-flex items-center gap-2 self-start rounded-full border border-[#E5E0D7] bg-white px-4 py-2 text-xs font-bold text-[#252A34] hover:border-[#CFC8BC] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E14D43] min-h-[40px] shrink-0"
          >
            <History className="w-3.5 h-3.5 text-[#E14D43]" aria-hidden="true" />
            Histórico
          </Link>
        </div>

        {/* Alerta discreto se houver tentativa em andamento */}
        {tentativaEmAndamento && (
          <div
            role="alert"
            aria-live="polite"
            className="rounded-2xl border border-[#F0C8C4] bg-[#FFF5F4] p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3">
              <span className="w-9 h-9 rounded-full bg-[#E14D43] text-white flex items-center justify-center shrink-0">
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#C63D34]">
                  Em andamento
                </p>
                <p className="text-sm font-bold text-[#14171F]">{tentativaEmAndamento.titulo}</p>
              </div>
            </div>
            <Link
              href={`/aluno/atividades/${tentativaEmAndamento.id}/realizar`}
              className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#E14D43] hover:bg-[#CA3F36] text-white px-4 py-2 text-xs font-bold transition-colors min-h-[40px] w-full sm:w-auto shrink-0"
            >
              Continuar agora
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>
        )}

        {/* Grade 2 colunas dos destaques */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-24 rounded-2xl border border-[#EAE5DC] bg-white/70 animate-pulse"
              />
            ))}
          </div>
        ) : (
          !error &&
          atividadesDestaque.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {atividadesDestaque.map((atv) => (
                <ActivityRowCard key={`dest-${atv.id}`} atv={atv} highlightFlame />
              ))}
            </div>
          )
        )}
      </section>

      {/* Seção 2: Todos os textos e atividades (Filtro por nível, ordenação pill e grade 2 cols) */}
      <section id="conteudo-atividades" className="space-y-4 pt-2 border-t border-[#EAE5DC]">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-[#14171F]">
              Todos os textos e atividades
            </h2>
            <p className="text-xs sm:text-sm text-[#616773]">
              Pratique compreensão de leitura e áudio — organize a biblioteca do jeito que preferir.
            </p>
          </div>

          {/* Controle segmentado de ordenação idêntico ao modelo */}
          <div
            role="tablist"
            aria-label="Ordenar biblioteca"
            className="inline-flex items-center gap-1 rounded-full border border-[#E5E0D7] bg-white p-1 self-start lg:self-auto overflow-x-auto max-w-full"
          >
            {(
              [
                { id: "nivel", label: "Por nível" },
                { id: "categoria", label: "Por categoria" },
                { id: "recentes", label: "Recentes" },
                { id: "audio", label: "Com áudio" },
              ] as const
            ).map((opt) => {
              const active = ordenacao === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setOrdenacao(opt.id)}
                  className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all min-h-[34px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E14D43] ${
                    active
                      ? "bg-[#E14D43] text-white shadow-xs"
                      : "text-[#4D525D] hover:text-[#14171F] hover:bg-[#FAF8F4]"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Abas de Trilha: Tudo | Grammar | Leitura & Áudio */}
        <div className="flex items-center gap-2 flex-wrap" role="group" aria-label="Filtrar por modalidade de prática">
          {(
            [
              { id: "todas", label: "Tudo", count: atividades.length },
              {
                id: "grammar",
                label: "Grammar",
                count: atividades.filter(isGrammarAtividade).length,
              },
              {
                id: "leitura",
                label: "Reading & Áudio",
                count: atividades.filter((a) => !isGrammarAtividade(a)).length,
              },
            ] as const
          ).map((item) => {
            const active = trilha === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => setTrilha(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-1.5 text-xs font-bold transition-all min-h-[38px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E14D43] ${
                  active
                    ? "border-[#14171F] bg-[#14171F] text-white shadow-2xs"
                    : "border-[#E5E0D7] bg-white text-[#252A34] hover:border-[#CFC8BC]"
                }`}
              >
                <span>{item.label}</span>
                <span className={active ? "text-white/75" : "text-[#8A909B]"}>{item.count}</span>
              </button>
            );
          })}
        </div>

        {/* Pílulas de Nível CEFR com contagem ao lado */}
        <div className="flex items-center gap-2 flex-wrap" role="group" aria-label="Filtrar por nível">
          {NIVEIS_CEFR.map((nivel) => {
            const active = filtroNivel === nivel;
            const count = nivel === "Todos" ? atividadesDaTrilha.length : contagemNiveis[nivel] || 0;

            return (
              <button
                key={nivel}
                type="button"
                aria-pressed={active}
                onClick={() => setFiltroNivel(nivel)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs transition-all min-h-[38px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E14D43] ${
                  active
                    ? "border-[#E14D43] bg-[#FFF5F4] text-[#C63D34] font-bold shadow-2xs"
                    : "border-[#E5E0D7] bg-white text-[#252A34] font-semibold hover:border-[#CFC8BC]"
                }`}
              >
                <span>{nivel}</span>
                <span className={`tabular-nums ${active ? "text-[#E14D43]" : "text-[#8A909B]"}`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Barra compacta de busca + filtros de origem/situação */}
        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="relative flex-1">
            <label htmlFor="busca-atividades" className="sr-only">
              Buscar por título, tema ou categoria
            </label>
            <Search
              className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8A909B]"
              aria-hidden="true"
            />
            <input
              id="busca-atividades"
              type="text"
              placeholder="Buscar texto, tema ou categoria..."
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              className="w-full pl-10 pr-4 py-2 text-sm bg-white border border-[#E5E0D7] rounded-full focus:outline-none focus:ring-2 focus:ring-[#E14D43] min-h-[42px]"
            />
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <select
              aria-label="Filtrar por origem"
              value={abaDestino}
              onChange={(e) => setAbaDestino(e.target.value as "todas" | "turma" | "individuais")}
              className="px-3.5 py-2 text-xs font-semibold bg-white border border-[#E5E0D7] rounded-full focus:outline-none focus:ring-2 focus:ring-[#E14D43] min-h-[42px]"
            >
              <option value="todas">Todas origens</option>
              <option value="turma">Da minha turma</option>
              <option value="individuais">Atribuídas a mim</option>
            </select>

            <select
              aria-label="Filtrar por situação"
              value={filtroSituacao}
              onChange={(e) => setFiltroSituacao(e.target.value as "todas" | "pendentes" | "concluidas")}
              className="px-3.5 py-2 text-xs font-semibold bg-white border border-[#E5E0D7] rounded-full focus:outline-none focus:ring-2 focus:ring-[#E14D43] min-h-[42px]"
            >
              <option value="todas">Todas situações</option>
              <option value="pendentes">Pendentes</option>
              <option value="concluidas">Concluídas</option>
            </select>
          </div>
        </div>

        {/* Resultado da biblioteca */}
        {loading ? (
          <div className="p-10 text-center text-[#616773] bg-white border border-[#EAE5DC] rounded-2xl">
            <div className="w-7 h-7 border-3 border-[#E14D43] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
            <p className="text-sm">Carregando textos e atividades...</p>
          </div>
        ) : error ? (
          <div
            role="alert"
            className="p-8 text-center bg-[#FFF5F4] border border-[#F0C8C4] rounded-2xl text-[#A9322A]"
          >
            <p className="font-semibold mb-3 text-sm">{error}</p>
            <button
              type="button"
              onClick={carregarDados}
              className="px-5 py-2 bg-[#E14D43] text-white rounded-full text-xs font-bold hover:bg-[#C83D34] min-h-[40px]"
            >
              Tentar novamente
            </button>
          </div>
        ) : atividadesFiltradas.length === 0 ? (
          <div className="p-10 text-center bg-white border border-[#EAE5DC] rounded-2xl text-[#616773] space-y-3">
            <BookOpen className="w-9 h-9 mx-auto text-[#B5B0A6]" aria-hidden="true" />
            <h3 className="text-base font-bold text-[#14171F]">Nenhuma atividade encontrada</h3>
            <p className="text-xs sm:text-sm max-w-md mx-auto">
              Nenhuma atividade corresponde aos filtros selecionados no momento.
            </p>
            <button
              type="button"
              onClick={() => {
                setBusca("");
                setTrilha("todas");
                setFiltroNivel("Todos");
                setFiltroSituacao("todas");
                setAbaDestino("todas");
                setOrdenacao("nivel");
              }}
              className="px-4 py-2 border border-[#E5E0D7] rounded-full text-xs font-bold text-[#14171F] hover:bg-[#FAF8F4] min-h-[40px]"
            >
              Limpar filtros
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5" aria-live="polite">
            {atividadesFiltradas.map((atv) => (
              <ActivityRowCard key={atv.id} atv={atv} />
            ))}
          </div>
        )}

        <p className="text-[11px] text-[#7D838E] pt-2">
          Referência operacional de níveis (A1–C2) alinhada à trilha da Juno Academy; não constitui certificação CEFR oficial.
        </p>
      </section>
    </div>
  );
}
