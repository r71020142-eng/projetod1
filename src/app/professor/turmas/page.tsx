"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  BookOpen,
  Users,
  Clock,
  ChevronRight,
  Search,
} from "lucide-react";
import { useProfessorIdentity } from "../ProfessorLayoutClient";
import { getBrowserSupabaseClient } from "@/lib/supabase/client";
import { utcToLocal } from "@/lib/dateUtils";

interface TurmaRow {
  id: string;
  nome: string;
  modalidade: string | null;
  nivel: string | null;
  dias_semana: string[] | null;
  horario: string | null;
  status: string | null;
  professor_id: string | null;
  professores_ids: string[] | null;
}

interface MatRow {
  turma_id: string;
  aluno_id: string;
}

interface AulaRow {
  id: string;
  turma_id: string;
  titulo: string;
  inicio_em: string;
  status: string;
}

interface TurmaCardData {
  id: string;
  nome: string;
  modalidade: string;
  nivel: string;
  diasSemana: string[];
  horario: string;
  status: string;
  totalAlunos: number;
  proximaAula?: {
    id: string;
    data: string;
    horario: string;
    titulo: string;
  } | null;
}

export default function ProfessorTurmasPage() {
  const identity = useProfessorIdentity();
  const [loading, setLoading] = useState(true);
  const [turmas, setTurmas] = useState<TurmaCardData[]>([]);
  const [busca, setBusca] = useState("");

  useEffect(() => {
    async function carregarTurmas() {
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
        const agoraUtc = new Date().toISOString();

        // Consulta turmas do professor (responsável ou co-docente)
        const { data: turmasData, error: turmasError } = await supabase
          .from("turmas")
          .select("id, nome, modalidade, nivel, dias_semana, horario, status, professor_id, professores_ids")
          .or(`professor_id.eq.${profId},professores_ids.cs.{${profId}}`)
          .neq("status", "arquivada")
          .order("nome", { ascending: true });

        if (turmasError) {
          console.error("[Professor Turmas] Erro ao buscar turmas:", turmasError);
        }

        const turmasList: TurmaCardData[] = [];
        const rawTurmas = (turmasData || []) as unknown as TurmaRow[];
        const turmasIds = rawTurmas.map((t) => t.id);

        if (turmasIds.length > 0) {
          // Contagem de matrículas ativas por turma
          const { data: matData } = await supabase
            .from("matriculas_turmas")
            .select("turma_id, aluno_id")
            .in("turma_id", turmasIds)
            .neq("status", "cancelada");

          // Próximas aulas de cada turma
          const { data: aulasData } = await supabase
            .from("aulas")
            .select("id, turma_id, titulo, inicio_em, status")
            .in("turma_id", turmasIds)
            .eq("status", "agendada")
            .gte("inicio_em", agoraUtc)
            .order("inicio_em", { ascending: true });

          const rawMat = (matData || []) as unknown as MatRow[];
          const rawAulas = (aulasData || []) as unknown as AulaRow[];

          for (const t of rawTurmas) {
            const alunosCount = rawMat.filter((m) => m.turma_id === t.id).length;
            const proxima = rawAulas.find((a) => a.turma_id === t.id);

            let proxInfo = null;
            if (proxima) {
              const { date, time } = utcToLocal(proxima.inicio_em);
              proxInfo = {
                id: proxima.id,
                titulo: proxima.titulo,
                data: date,
                horario: time,
              };
            }

            turmasList.push({
              id: t.id,
              nome: t.nome,
              modalidade: t.modalidade || "grupo",
              nivel: t.nivel || "A1",
              diasSemana: t.dias_semana || [],
              horario: t.horario || "--:--",
              status: t.status || "ativa",
              totalAlunos: alunosCount,
              proximaAula: proxInfo,
            });
          }
        }

        setTurmas(turmasList);
      } catch (err) {
        console.error("[Professor Turmas] Erro geral:", err);
      } finally {
        setLoading(false);
      }
    }

    carregarTurmas();
  }, [identity]);

  const turmasFiltradas = turmas.filter((t) => {
    if (!busca.trim()) return true;
    const q = busca.toLowerCase();
    return (
      t.nome.toLowerCase().includes(q) ||
      t.nivel.toLowerCase().includes(q) ||
      t.modalidade.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Minhas Turmas
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Acompanhe suas turmas atribuídas, histórico de aulas e alunos matriculados.
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" aria-hidden="true" />
          <input
            type="text"
            placeholder="Buscar turmas..."
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs text-slate-800 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 bg-white"
          />
        </div>
      </div>

      {/* Lista de Turmas */}
      {loading ? (
        <div className="flex flex-col items-center justify-center min-h-[300px] gap-2">
          <div className="h-7 w-7 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
          <p className="text-xs text-slate-500">Carregando suas turmas...</p>
        </div>
      ) : turmasFiltradas.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {turmasFiltradas.map((turma) => (
            <Link
              key={turma.id}
              href={`/professor/turmas/${turma.id}`}
              className="bg-white rounded-2xl p-5 border border-slate-200/80 hover:border-indigo-400 shadow-xs hover:shadow-md transition-all flex flex-col justify-between group"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-700 font-extrabold text-xs flex items-center justify-center">
                      {turma.nivel}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                      {turma.modalidade === "individual" ? "VIP Individual" : "Grupo"}
                    </span>
                  </div>

                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                      turma.status === "ativa" || turma.status === "em_andamento"
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-blue-50 text-blue-700"
                    }`}
                  >
                    {turma.status}
                  </span>
                </div>

                <h3 className="text-base font-bold text-slate-900 group-hover:text-indigo-600 transition-colors">
                  {turma.nome}
                </h3>

                <div className="space-y-1.5 text-xs text-slate-600 pt-2 border-t border-slate-100">
                  <div className="flex items-center gap-2">
                    <Users className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                    <span>
                      {turma.totalAlunos} {turma.totalAlunos === 1 ? "aluno matriculado" : "alunos matriculados"}
                    </span>
                  </div>

                  {turma.horario && (
                    <div className="flex items-center gap-2">
                      <Clock className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                      <span>Horário padrão: {turma.horario}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Próxima Aula & Link */}
              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                {turma.proximaAula ? (
                  <div className="text-[11px] text-slate-500">
                    Próx: <span className="font-semibold text-slate-800">{turma.proximaAula.data} às {turma.proximaAula.horario}</span>
                  </div>
                ) : (
                  <span className="text-[11px] text-slate-400">Sem próxima aula</span>
                )}

                <span className="text-xs font-semibold text-indigo-600 flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                  Ver Turma
                  <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <div className="bg-white rounded-2xl p-12 text-center border border-slate-200">
          <BookOpen className="w-10 h-10 text-slate-300 mx-auto mb-3" aria-hidden="true" />
          <h3 className="text-sm font-bold text-slate-800">Nenhuma turma encontrada</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
            Não existem turmas vinculadas ao seu perfil de professor no momento.
          </p>
        </div>
      )}
    </div>
  );
}
