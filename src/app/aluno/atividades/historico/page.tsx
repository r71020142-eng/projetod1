"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import Link from "next/link";
import {
  History,
  ArrowLeft,
  Clock,
  ChevronRight,
  BookOpen,
  Calendar,
} from "lucide-react";
import { atividadeInterativaRepository } from "@/data/atividadeInterativaRepository";

interface TentativaHistoricoItem {
  id: string;
  exercicio_id: string;
  exercicio_titulo: string;
  exercicio_nivel: string;
  numero_tentativa: number;
  iniciada_em: string;
  concluida_em?: string;
  created_at?: string;
  tempo_gasto_segundos: number;
  status: string;
  total_questoes: number;
  total_acertos: number;
  total_erros: number;
  pontos_obtidos: number;
  pontos_totais: number;
  nota_final: number;
  percentual_aproveitamento: number;
  aprovado: boolean;
}

export default function HistoricoAtividadesAlunoPage() {
  const [tentativas, setTentativas] = useState<TentativaHistoricoItem[]>([]);
  const [loading, setLoading] = useState(true);

  const carregarHistorico = useCallback(async () => {
    setLoading(true);
    try {
      const data = await atividadeInterativaRepository.listarHistoricoAluno();
      setTentativas(data as unknown as TentativaHistoricoItem[]);
    } catch (err) {
      console.error("Erro ao carregar histórico:", err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    carregarHistorico();
  }, [carregarHistorico]);

  const metricas = useMemo(() => {
    const total = tentativas.length;
    const concluidas = tentativas.filter((t) => t.status === "concluida");
    const media =
      concluidas.length > 0
        ? (concluidas.reduce((acc, curr) => acc + Number(curr.nota_final || 0), 0) / concluidas.length).toFixed(1)
        : "—";
    const totalQuestoes = concluidas.reduce((acc, curr) => acc + Number(curr.total_questoes || 0), 0);
    const totalAcertos = concluidas.reduce((acc, curr) => acc + Number(curr.total_acertos || 0), 0);
    const percentualGlobal = totalQuestoes > 0 ? Math.round((totalAcertos / totalQuestoes) * 100) : 0;

    return { total, media, percentualGlobal, concluidasCount: concluidas.length };
  }, [tentativas]);

  const formatarTempo = (segundos: number) => {
    const mins = Math.floor(segundos / 60);
    const secs = Math.floor(segundos % 60);
    return `${mins}m ${secs}s`;
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-16 animate-in fade-in duration-200">
      {/* Retorno */}
      <div>
        <Link
          href="/aluno/atividades"
          className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors p-1 rounded focus:outline-none focus:ring-1 focus:ring-primary min-h-[44px]"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          Voltar para a biblioteca de atividades
        </Link>
      </div>

      {/* Cabeçalho */}
      <div className="bg-card border border-border rounded-xl p-6 shadow-sm space-y-4">
        <div className="flex items-center gap-3">
          <span className="p-2 bg-primary/10 text-primary rounded-lg">
            <History className="w-6 h-6" aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-2xl font-bold text-foreground tracking-tight">
              Histórico Geral de Tentativas
            </h1>
            <p className="text-sm text-muted-foreground">
              Acompanhe seu desempenho cronológico, duração de cada prática e evolução de notas.
            </p>
          </div>
        </div>

        {/* Estatísticas Consolidadas */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-4 border-t border-border/60">
          <div className="p-3 bg-muted/40 rounded-lg">
            <span className="text-xs text-muted-foreground block">Tentativas Realizadas</span>
            <span className="text-xl font-bold text-foreground">{metricas.total}</span>
          </div>
          <div className="p-3 bg-muted/40 rounded-lg">
            <span className="text-xs text-muted-foreground block">Atividades Concluídas</span>
            <span className="text-xl font-bold text-emerald-600 dark:text-emerald-400">
              {metricas.concluidasCount}
            </span>
          </div>
          <div className="p-3 bg-muted/40 rounded-lg">
            <span className="text-xs text-muted-foreground block">Média de Nota</span>
            <span className="text-xl font-bold text-primary">{metricas.media} / 10</span>
          </div>
          <div className="p-3 bg-muted/40 rounded-lg">
            <span className="text-xs text-muted-foreground block">Aproveitamento Global</span>
            <span className="text-xl font-bold text-purple-600 dark:text-purple-400">
              {metricas.percentualGlobal}%
            </span>
          </div>
        </div>
      </div>

      {/* Lista Histórica */}
      {loading ? (
        <div className="p-12 text-center text-muted-foreground bg-card border border-border rounded-xl">
          <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-sm">Carregando histórico de práticas...</p>
        </div>
      ) : tentativas.length === 0 ? (
        <div className="p-12 text-center bg-card border border-border rounded-xl text-muted-foreground space-y-3">
          <BookOpen className="w-10 h-10 mx-auto text-muted-foreground/50" aria-hidden="true" />
          <h3 className="text-base font-semibold text-foreground">Nenhuma tentativa realizada ainda</h3>
          <p className="text-sm max-w-sm mx-auto">
            Inicie uma prática na biblioteca de atividades interativas para registrar seu histórico de desempenho.
          </p>
          <Link
            href="/aluno/atividades"
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary text-primary-foreground font-semibold rounded-lg hover:bg-primary/90 text-sm min-h-[44px]"
          >
            Explorar Biblioteca
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {tentativas.map((item) => {
            const isConcluida = item.status === "concluida";
            const dataIso = item.concluida_em || item.iniciada_em || item.created_at || new Date().toISOString();
            const dataFormatada = new Date(dataIso).toLocaleDateString("pt-BR", {
              day: "2-digit",
              month: "2-digit",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            });

            return (
              <div
                key={item.id}
                className="bg-card border border-border rounded-xl p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:border-border/80 transition-all"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="px-2 py-0.5 text-xs font-bold rounded bg-primary/10 text-primary">
                      {item.exercicio_nivel || "Nível"}
                    </span>
                    <span className="text-xs font-semibold text-muted-foreground">
                      Tentativa #{item.numero_tentativa || 1}
                    </span>
                    <span
                      className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                        isConcluida
                          ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                          : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                      }`}
                    >
                      {isConcluida ? "Concluída" : "Em andamento"}
                    </span>
                  </div>

                  <h3 className="font-bold text-base text-foreground">
                    {item.exercicio_titulo || "Atividade Interativa"}
                  </h3>

                  <div className="flex items-center gap-4 text-xs text-muted-foreground pt-0.5">
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" aria-hidden="true" />
                      {dataFormatada}
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                      {formatarTempo(item.tempo_gasto_segundos || 0)}
                    </span>
                    {isConcluida && (
                      <span>
                        Acertos: {item.total_acertos || 0}/{item.total_questoes || 0}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-4 justify-between sm:justify-end border-t sm:border-t-0 pt-3 sm:pt-0">
                  {isConcluida ? (
                    <div className="text-right">
                      <span className="text-xl font-extrabold text-foreground block">
                        {Number(item.nota_final || 0).toFixed(1)} / 10
                      </span>
                      <span className="text-xs text-muted-foreground block">
                        {item.percentual_aproveitamento || 0}% de aproveitamento
                      </span>
                    </div>
                  ) : (
                    <span className="text-xs text-amber-600 dark:text-amber-400 font-semibold">
                      Respostas em rascunho
                    </span>
                  )}

                  <Link
                    href={`/aluno/atividades/${item.exercicio_id}`}
                    className="inline-flex items-center gap-1 px-4 py-2 border border-border bg-muted/60 text-foreground text-xs font-semibold rounded-lg hover:bg-muted transition-colors min-h-[44px]"
                  >
                    Ver Atividade
                    <ChevronRight className="w-4 h-4" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
