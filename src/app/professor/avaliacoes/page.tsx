"use client";

import React, { useState, useEffect } from "react";
import {
  BarChart2,
  Star,
} from "lucide-react";
import { useProfessorIdentity } from "../ProfessorLayoutClient";
import { getBrowserSupabaseClient } from "@/lib/supabase/client";

interface AvaliacaoDbRow {
  id: string;
  titulo: string;
  tipo: string | null;
  status: string | null;
  destino_turma_id?: string;
}

interface FeedDbRow {
  id: string;
  aula_id: string;
  nota_aula: number;
  opiniao_aula: string | null;
  nota_professor: number;
  opiniao_professor: string | null;
  created_at: string;
  aulas: { id: string; titulo: string; inicio_em: string } | null;
  alunos: { id: string; nome_completo: string } | null;
}

interface AvaliacaoPedagogicaItem {
  id: string;
  titulo: string;
  tipo: string;
  status: string;
  turmaId?: string;
  totalTentativas: number;
}

interface FeedbackAulaItem {
  id: string;
  aulaTitulo: string;
  data: string;
  notaAula: number;
  opiniaoAula: string | null;
  notaProfessor: number;
  opiniaoProfessor: string | null;
  alunoNome?: string;
}

export default function ProfessorAvaliacoesPage() {
  const identity = useProfessorIdentity();
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"pedagogicas" | "feedbacks">("pedagogicas");

  const [avaliacoes, setAvaliacoes] = useState<AvaliacaoPedagogicaItem[]>([]);
  const [feedbacks, setFeedbacks] = useState<FeedbackAulaItem[]>([]);
  const [mediaProfessor, setMediaProfessor] = useState<number | null>(null);

  useEffect(() => {
    async function carregarDados() {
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
          .select("id")
          .or(`professor_id.eq.${profId},professores_ids.cs.{${profId}}`);

        const rawTurmas = (turmasData || []) as Array<{ id: string }>;
        const turmasIds = rawTurmas.map((t) => t.id);

        // 2. Avaliações pedagógicas vinculadas
        let avList: AvaliacaoDbRow[] = [];
        if (turmasIds.length > 0) {
          const { data: avData } = await supabase
            .from("avaliacoes")
            .select("id, titulo, tipo, status, destino_turma_id")
            .or(`professor_id.eq.${profId},destino_turma_id.in.(${turmasIds.join(",")})`);

          avList = (avData || []) as AvaliacaoDbRow[];
        } else {
          const { data: avData } = await supabase
            .from("avaliacoes")
            .select("id, titulo, tipo, status, destino_turma_id")
            .eq("professor_id", profId);

          avList = (avData || []) as AvaliacaoDbRow[];
        }

        const formatadas: AvaliacaoPedagogicaItem[] = avList.map((a) => ({
          id: a.id,
          titulo: a.titulo,
          tipo: a.tipo || "mista",
          status: a.status || "publicada",
          turmaId: a.destino_turma_id,
          totalTentativas: 0,
        }));
        setAvaliacoes(formatadas);

        // 3. Avaliações pós-aula dos alunos (avaliacoes_aulas)
        const { data: feedData } = await supabase
          .from("avaliacoes_aulas")
          .select(`
            id, aula_id, nota_aula, opiniao_aula, nota_professor, opiniao_professor, created_at,
            aulas ( id, titulo, inicio_em ),
            alunos ( id, nome_completo )
          `)
          .eq("professor_id", profId)
          .order("created_at", { ascending: false });

        let somaNotasProf = 0;
        let countNotas = 0;

        const rawFeeds = (feedData || []) as unknown as FeedDbRow[];
        const feedList: FeedbackAulaItem[] = rawFeeds.map((f) => {
          if (f.nota_professor) {
            somaNotasProf += f.nota_professor;
            countNotas++;
          }
          return {
            id: f.id,
            aulaTitulo: f.aulas?.titulo || "Aula",
            data: f.created_at ? new Date(f.created_at).toLocaleDateString("pt-BR") : "",
            notaAula: f.nota_aula,
            opiniaoAula: f.opiniao_aula,
            notaProfessor: f.nota_professor,
            opiniaoProfessor: f.opiniao_professor,
            alunoNome: f.alunos?.nome_completo || "Aluno",
          };
        });

        setFeedbacks(feedList);
        setMediaProfessor(countNotas > 0 ? Number((somaNotasProf / countNotas).toFixed(1)) : null);
      } catch (err) {
        console.error("[Professor Avaliações] Erro geral:", err);
      } finally {
        setLoading(false);
      }
    }

    carregarDados();
  }, [identity]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Avaliações e Feedbacks
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Acompanhe as provas pedagógicas das turmas e as notas e comentários dos alunos.
          </p>
        </div>

        {mediaProfessor !== null && (
          <div className="flex items-center gap-2.5 bg-amber-50 border border-amber-200/80 px-4 py-2 rounded-2xl">
            <Star className="w-5 h-5 text-amber-500 fill-amber-500" />
            <div>
              <span className="text-[10px] font-bold text-amber-800 uppercase tracking-wider block">
                Média Docente
              </span>
              <span className="text-base font-extrabold text-amber-950">
                {mediaProfessor} / 5.0
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200">
        <button
          onClick={() => setActiveTab("pedagogicas")}
          className={`pb-3 text-xs sm:text-sm font-semibold transition-colors relative ${
            activeTab === "pedagogicas"
              ? "text-indigo-600 border-b-2 border-indigo-600"
              : "text-slate-500 hover:text-slate-900"
          }`}
        >
          Provas & Avaliações ({avaliacoes.length})
        </button>

        <button
          onClick={() => setActiveTab("feedbacks")}
          className={`pb-3 text-xs sm:text-sm font-semibold transition-colors relative ${
            activeTab === "feedbacks"
              ? "text-indigo-600 border-b-2 border-indigo-600"
              : "text-slate-500 hover:text-slate-900"
          }`}
        >
          Feedbacks Pós-Aula ({feedbacks.length})
        </button>
      </div>

      {/* Tab 1: Provas */}
      {activeTab === "pedagogicas" && (
        <div className="space-y-4">
          {loading ? (
            <div className="flex flex-col items-center justify-center min-h-[250px] gap-2">
              <div className="h-7 w-7 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
              <p className="text-xs text-slate-500">Carregando avaliações...</p>
            </div>
          ) : avaliacoes.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {avaliacoes.map((av) => (
                <div
                  key={av.id}
                  className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs flex flex-col justify-between"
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
            <div className="bg-white rounded-2xl p-12 text-center border border-slate-200">
              <BarChart2 className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <h3 className="text-sm font-bold text-slate-800">Nenhuma avaliação atribuída</h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
                As avaliações formais das suas turmas serão listadas nesta área.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Feedbacks */}
      {activeTab === "feedbacks" && (
        <div className="space-y-4">
          {loading ? (
            <div className="flex flex-col items-center justify-center min-h-[250px] gap-2">
              <div className="h-7 w-7 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
              <p className="text-xs text-slate-500">Carregando feedbacks...</p>
            </div>
          ) : feedbacks.length > 0 ? (
            <div className="space-y-3">
              {feedbacks.map((fb) => (
                <div
                  key={fb.id}
                  className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200/80 shadow-xs space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-slate-900">{fb.aulaTitulo}</p>
                      <p className="text-xs text-slate-500">
                        Aluno: {fb.alunoNome} • Avaliado em {fb.data}
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="flex items-center gap-1 bg-amber-50 px-2.5 py-1 rounded-xl border border-amber-200">
                        <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                        <span className="text-xs font-bold text-amber-900">
                          {fb.notaProfessor} / 5
                        </span>
                      </div>
                    </div>
                  </div>

                  {(fb.opiniaoProfessor || fb.opiniaoAula) && (
                    <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 text-xs text-slate-700 space-y-1">
                      {fb.opiniaoProfessor && (
                        <p>
                          <span className="font-semibold text-slate-800">Sobre o Professor:</span>{" "}
                          &quot;{fb.opiniaoProfessor}&quot;
                        </p>
                      )}
                      {fb.opiniaoAula && (
                        <p>
                          <span className="font-semibold text-slate-800">Sobre a Aula:</span>{" "}
                          &quot;{fb.opiniaoAula}&quot;
                        </p>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="bg-white rounded-2xl p-12 text-center border border-slate-200">
              <Star className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <h3 className="text-sm font-bold text-slate-800">Nenhum feedback pós-aula registrado</h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
                Após a conclusão das aulas, as avaliações dos seus alunos aparecerão aqui.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
