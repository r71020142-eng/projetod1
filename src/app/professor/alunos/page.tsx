"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  Users,
  Search,
  ChevronRight,
} from "lucide-react";
import { useProfessorIdentity } from "../ProfessorLayoutClient";
import { getBrowserSupabaseClient } from "@/lib/supabase/client";
import { utcToLocal } from "@/lib/dateUtils";

interface TurmaSimpleRow {
  id: string;
  nome: string;
}

interface MatSimpleRow {
  aluno_id: string;
  turma_id: string;
  status: string;
}

interface AlunoSimpleRow {
  id: string;
  nome_completo: string;
  avatar_url: string | null;
  nivel_operacional: string | null;
  objetivo: string | null;
}

interface PresencaSimpleRow {
  aluno_id: string;
  status: string;
  aula_id: string;
}

interface AulaSimpleRow {
  id: string;
  inicio_em: string;
  turma_id: string;
}

interface EntregaSimpleRow {
  aluno_id: string;
  status: string;
}

interface AlunoVinculado {
  id: string;
  nomeCompleto: string;
  avatarUrl: string | null;
  nivelOperacional: string;
  objetivoIngles: string;
  turmasNomes: string[];
  frequenciaPorcentagem: number | null;
  ultimaAulaData: string | null;
  atividadesPendentesCount: number;
}

export default function ProfessorAlunosPage() {
  const identity = useProfessorIdentity();
  const [loading, setLoading] = useState(true);
  const [alunos, setAlunos] = useState<AlunoVinculado[]>([]);
  const [busca, setBusca] = useState("");

  useEffect(() => {
    async function carregarAlunos() {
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

        // 1. Obtém turmas do professor
        const { data: turmasData } = await supabase
          .from("turmas")
          .select("id, nome")
          .or(`professor_id.eq.${profId},professores_ids.cs.{${profId}}`)
          .neq("status", "arquivada");

        const rawTurmas = (turmasData || []) as unknown as TurmaSimpleRow[];
        const turmasIds = rawTurmas.map((t) => t.id);
        const turmasMap = new Map<string, string>(
          rawTurmas.map((t) => [t.id, t.nome])
        );

        if (turmasIds.length === 0) {
          setAlunos([]);
          setLoading(false);
          return;
        }

        // 2. Obtém matrículas ativas nas turmas do professor
        const { data: matriculasData } = await supabase
          .from("matriculas_turmas")
          .select("aluno_id, turma_id, status")
          .in("turma_id", turmasIds)
          .neq("status", "cancelada");

        const alunoTurmasMap: Record<string, string[]> = {};
        const rawMat = (matriculasData || []) as unknown as MatSimpleRow[];
        for (const m of rawMat) {
          if (!alunoTurmasMap[m.aluno_id]) alunoTurmasMap[m.aluno_id] = [];
          const tNome = turmasMap.get(m.turma_id);
          if (tNome && !alunoTurmasMap[m.aluno_id].includes(tNome)) {
            alunoTurmasMap[m.aluno_id].push(tNome);
          }
        }

        const alunoIds = Object.keys(alunoTurmasMap);
        if (alunoIds.length === 0) {
          setAlunos([]);
          setLoading(false);
          return;
        }

        // 3. Consulta dados estritamente pedagógicos dos alunos vinculados (RLS aplicada)
        const { data: alunosData } = await supabase
          .from("alunos")
          .select("id, nome_completo, avatar_url, nivel_operacional, objetivo")
          .in("id", alunoIds);

        // 4. Consulta histórico de presença e última aula
        const { data: presencasData } = await supabase
          .from("presencas_aulas")
          .select("aluno_id, status, aula_id")
          .in("aluno_id", alunoIds);

        // 5. Consulta aulas das turmas do professor
        const { data: aulasData } = await supabase
          .from("aulas")
          .select("id, inicio_em, turma_id")
          .in("turma_id", turmasIds)
          .order("inicio_em", { ascending: false });

        // 6. Consulta entregas de atividades pendentes
        const { data: entregasData } = await supabase
          .from("entregas_atividades")
          .select("aluno_id, status")
          .in("aluno_id", alunoIds)
          .eq("status", "pendente");

        const rawAlunos = (alunosData || []) as unknown as AlunoSimpleRow[];
        const rawPresencas = (presencasData || []) as unknown as PresencaSimpleRow[];
        const rawAulas = (aulasData || []) as unknown as AulaSimpleRow[];
        const rawEntregas = (entregasData || []) as unknown as EntregaSimpleRow[];

        const alunosFormatados: AlunoVinculado[] = rawAlunos.map((a) => {
          // Presença do aluno
          const presencasAluno = rawPresencas.filter(
            (p) => p.aluno_id === a.id && p.status !== "nao_registrado"
          );
          const presentes = presencasAluno.filter(
            (p) => p.status === "presente" || p.status === "justificado"
          ).length;
          const freq = presencasAluno.length > 0 ? Math.round((presentes / presencasAluno.length) * 100) : null;

          // Última aula assistida
          const presencasConfirmadas = rawPresencas.filter(
            (p) => p.aluno_id === a.id && (p.status === "presente" || p.status === "justificado")
          );
          let ultAulaStr: string | null = null;
          if (presencasConfirmadas.length > 0) {
            const ultimaPresenca = presencasConfirmadas[0];
            const aulaMatch = rawAulas.find((al) => al.id === ultimaPresenca.aula_id);
            if (aulaMatch) {
              const { date } = utcToLocal(aulaMatch.inicio_em);
              ultAulaStr = date;
            }
          }

          // Atividades pendentes
          const pendentes = rawEntregas.filter((e) => e.aluno_id === a.id).length;

          return {
            id: a.id,
            nomeCompleto: a.nome_completo,
            avatarUrl: a.avatar_url,
            nivelOperacional: a.nivel_operacional || "A1",
            objetivoIngles: a.objetivo || "Fluência e comunicação profissional",
            turmasNomes: alunoTurmasMap[a.id] || [],
            frequenciaPorcentagem: freq,
            ultimaAulaData: ultAulaStr,
            atividadesPendentesCount: pendentes,
          };
        });

        setAlunos(alunosFormatados);
      } catch (err) {
        console.error("[Professor Alunos] Erro geral:", err);
      } finally {
        setLoading(false);
      }
    }

    carregarAlunos();
  }, [identity]);

  const alunosFiltrados = alunos.filter((a) => {
    if (!busca.trim()) return true;
    const q = busca.toLowerCase();
    return (
      a.nomeCompleto.toLowerCase().includes(q) ||
      a.nivelOperacional.toLowerCase().includes(q) ||
      a.turmasNomes.some((t) => t.toLowerCase().includes(q))
    );
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Meus Alunos
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Acompanhe o desenvolvimento pedagógico e a assiduidade dos seus alunos ativos.
          </p>
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" aria-hidden="true" />
          <input
            type="text"
            placeholder="Buscar por nome, nível ou turma..."
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs text-slate-800 placeholder-slate-400 focus:outline-hidden focus:ring-2 focus:ring-indigo-500 bg-white"
          />
        </div>
      </div>

      {/* Lista de Alunos */}
      {loading ? (
        <div className="flex flex-col items-center justify-center min-h-[300px] gap-2">
          <div className="h-7 w-7 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
          <p className="text-xs text-slate-500">Carregando seus alunos...</p>
        </div>
      ) : alunosFiltrados.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {alunosFiltrados.map((aluno) => (
            <Link
              key={aluno.id}
              href={`/professor/alunos/${aluno.id}`}
              className="bg-white rounded-2xl p-5 border border-slate-200/80 hover:border-indigo-400 shadow-xs hover:shadow-md transition-all flex flex-col justify-between group"
            >
              <div className="space-y-3">
                {/* Avatar e Nome */}
                <div className="flex items-center gap-3">
                  <div className="relative w-11 h-11 rounded-full overflow-hidden bg-gradient-to-tr from-indigo-600 to-indigo-400 text-white font-bold text-sm flex items-center justify-center shrink-0 shadow-xs">
                    {aluno.avatarUrl ? (
                      <Image
                        src={aluno.avatarUrl}
                        alt={aluno.nomeCompleto}
                        fill
                        className="object-cover"
                      />
                    ) : (
                      <span>{aluno.nomeCompleto.slice(0, 2).toUpperCase()}</span>
                    )}
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 group-hover:text-indigo-600 transition-colors">
                      {aluno.nomeCompleto}
                    </h3>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-md uppercase tracking-wider bg-indigo-50 text-indigo-700">
                      Nível {aluno.nivelOperacional}
                    </span>
                  </div>
                </div>

                {/* Turmas Vinculadas */}
                <div className="text-xs text-slate-600 space-y-1">
                  <span className="text-[11px] font-medium text-slate-400 block">Turmas Vinculadas:</span>
                  <div className="flex flex-wrap gap-1.5">
                    {aluno.turmasNomes.map((t, idx) => (
                      <span key={idx} className="bg-slate-100 text-slate-700 text-[10px] font-medium px-2 py-0.5 rounded-md">
                        {t}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Objetivo */}
                <div className="text-xs text-slate-600">
                  <span className="text-[11px] font-medium text-slate-400 block">Objetivo:</span>
                  <p className="text-[11px] text-slate-700 line-clamp-1 italic">
                    &quot;{aluno.objetivoIngles}&quot;
                  </p>
                </div>

                {/* Métricas Pedagógicas */}
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-100 text-xs">
                  <div className="bg-slate-50 p-2 rounded-xl">
                    <span className="text-[10px] text-slate-400 block">Frequência</span>
                    <span className="font-bold text-slate-800">
                      {aluno.frequenciaPorcentagem !== null ? `${aluno.frequenciaPorcentagem}%` : "--"}
                    </span>
                  </div>
                  <div className="bg-slate-50 p-2 rounded-xl">
                    <span className="text-[10px] text-slate-400 block">Última Aula</span>
                    <span className="font-bold text-slate-800 text-[11px]">
                      {aluno.ultimaAulaData || "N/A"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Footer */}
              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                <span className="text-[11px] text-indigo-600 font-semibold">
                  Evolução Pedagógica
                </span>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-indigo-600 group-hover:translate-x-0.5 transition-all" />
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <div className="bg-white rounded-2xl p-12 text-center border border-slate-200">
          <Users className="w-10 h-10 text-slate-300 mx-auto mb-3" aria-hidden="true" />
          <h3 className="text-sm font-bold text-slate-800">Nenhum aluno encontrado</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
            Não foram localizados alunos vinculados às suas turmas com matrícula ativa.
          </p>
        </div>
      )}
    </div>
  );
}
