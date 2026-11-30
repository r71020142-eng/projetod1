"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import {
  Calendar,
  BookOpen,
  Clock,
  Video,
  FileCheck,
  PlusCircle,
  CheckCircle,
  ExternalLink,
  ChevronRight,
  Sparkles,
} from "lucide-react";
import { useProfessorIdentity } from "./ProfessorLayoutClient";
import { getBrowserSupabaseClient } from "@/lib/supabase/client";
import { utcToLocal } from "@/lib/dateUtils";

interface TurmaDbRow {
  id: string;
  nome: string;
  modalidade: string;
  nivel: string;
  status: string;
  professor_id: string;
  professores_ids: string[];
}

interface MatDbRow {
  aluno_id: string;
  turma_id: string;
}

interface AulaDbRow {
  id: string;
  turma_id: string;
  professor_id: string;
  inicio_em: string;
  fim_em: string;
  titulo: string;
  status: string;
  meeting_url: string | null;
}

interface ProximaAulaInfo {
  id: string;
  titulo: string;
  turmaNome: string;
  turmaId: string;
  data: string;
  horario: string;
  meetingUrl: string | null;
  alunoNome?: string;
  isIndividual?: boolean;
}

interface TurmaResumo {
  id: string;
  nome: string;
  modalidade: string;
  nivel: string;
  totalAlunos: number;
}

interface CorrecaoPendente {
  id: string;
  tipo: "atividade" | "self_presentation";
  titulo: string;
  alunoNome: string;
  dataEnvio: string;
}

export default function ProfessorDashboardPage() {
  const identity = useProfessorIdentity();

  const [loading, setLoading] = useState(true);
  const [indicadores, setIndicadores] = useState({
    turmasAtivas: 0,
    alunosVinculados: 0,
    aulasSemana: 0,
    presencasPendentes: 0,
    atividadesPendentes: 0,
    selfPresentationsPendentes: 0,
  });

  const [proximaAula, setProximaAula] = useState<ProximaAulaInfo | null>(null);
  const [aulasHoje, setAulasHoje] = useState<ProximaAulaInfo[]>([]);
  const [minhasTurmas, setMinhasTurmas] = useState<TurmaResumo[]>([]);
  const [correcoesPendentes, setCorrecoesPendentes] = useState<CorrecaoPendente[]>([]);

  useEffect(() => {
    async function carregarDashboard() {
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
        const profId = identity.professorId;
        const agoraUtc = new Date().toISOString();

        // Início e fim do dia atual (UTC aproximado)
        const hojeInicio = new Date();
        hojeInicio.setHours(0, 0, 0, 0);
        const hojeFim = new Date();
        hojeFim.setHours(23, 59, 59, 999);

        // Início e fim da semana
        const inicioSemana = new Date();
        inicioSemana.setDate(inicioSemana.getDate() - inicioSemana.getDay());
        inicioSemana.setHours(0, 0, 0, 0);
        const fimSemana = new Date(inicioSemana);
        fimSemana.setDate(fimSemana.getDate() + 7);

        // 1. Minhas Turmas
        const { data: turmasData } = await supabase
          .from("turmas")
          .select("id, nome, modalidade, nivel, status, professor_id, professores_ids")
          .or(`professor_id.eq.${profId},professores_ids.cs.{${profId}}`)
          .neq("status", "arquivada");

        const turmasList: TurmaResumo[] = [];
        const rawTurmas = (turmasData || []) as unknown as TurmaDbRow[];
        const turmasIds = rawTurmas.map((t) => t.id);

        // 2. Alunos matriculados nas minhas turmas
        let alunosCount = 0;
        if (turmasIds.length > 0) {
          const { data: matriculasData } = await supabase
            .from("matriculas_turmas")
            .select("aluno_id, turma_id")
            .in("turma_id", turmasIds)
            .neq("status", "cancelada");

          const rawMat = (matriculasData || []) as unknown as MatDbRow[];
          const uniqueAlunos = new Set(rawMat.map((m) => m.aluno_id));
          alunosCount = uniqueAlunos.size;

          for (const t of rawTurmas) {
            const count = rawMat.filter((m) => m.turma_id === t.id).length;
            turmasList.push({
              id: t.id,
              nome: t.nome,
              modalidade: t.modalidade,
              nivel: t.nivel,
              totalAlunos: count,
            });
          }
        }
        setMinhasTurmas(turmasList);

        // 3. Aulas do Professor
        const { data: aulasData } = await supabase
          .from("aulas")
          .select("id, turma_id, professor_id, inicio_em, fim_em, titulo, status, meeting_url")
          .eq("professor_id", profId)
          .neq("status", "cancelada")
          .order("inicio_em", { ascending: true });

        const todasAulas = (aulasData || []) as unknown as AulaDbRow[];

        // Próxima aula (primeira após agora)
        const futuras = todasAulas.filter((a) => a.inicio_em >= agoraUtc && a.status === "agendada");
        if (futuras.length > 0) {
          const prox = futuras[0];
          const turma = turmasList.find((t) => t.id === prox.turma_id);
          const { date, time } = utcToLocal(prox.inicio_em);
          setProximaAula({
            id: prox.id,
            titulo: prox.titulo,
            turmaNome: turma ? turma.nome : "Turma",
            turmaId: prox.turma_id,
            data: date,
            horario: time,
            meetingUrl: prox.meeting_url,
          });
        }

        // Aulas de hoje
        const hojeStr = new Date().toISOString().split("T")[0];
        const deHoje = todasAulas.filter((a) => {
          const { date } = utcToLocal(a.inicio_em);
          return date === hojeStr;
        });

        setAulasHoje(
          deHoje.map((a) => {
            const turma = turmasList.find((t) => t.id === a.turma_id);
            const { date, time } = utcToLocal(a.inicio_em);
            return {
              id: a.id,
              titulo: a.titulo,
              turmaNome: turma ? turma.nome : "Turma",
              turmaId: a.turma_id,
              data: date,
              horario: time,
              meetingUrl: a.meeting_url,
            };
          })
        );

        // Aulas da semana
        const aulasSemanaCount = todasAulas.filter(
          (a) => a.inicio_em >= inicioSemana.toISOString() && a.inicio_em <= fimSemana.toISOString()
        ).length;

        // Presenças pendentes (aulas passadas sem registro de chamada completo)
        const aulasPassadas = todasAulas.filter(
          (a) => a.fim_em < agoraUtc && a.status === "agendada"
        );

        // 4. Atividades pendentes de correção
        const { data: entregasData } = await supabase
          .from("entregas_atividades")
          .select("id, atividade_id, aluno_id, status, entregue_em")
          .eq("status", "pendente")
          .order("entregue_em", { ascending: false })
          .limit(5);

        // 5. Self Presentations pendentes
        const { data: spData } = await supabase
          .from("self_presentations")
          .select("id, aluno_id, aluno_nome, titulo, status, created_at")
          .eq("status", "enviada")
          .limit(5);

        const pendenciasList: CorrecaoPendente[] = [];

        if (entregasData && entregasData.length > 0) {
          for (const ent of entregasData) {
            pendenciasList.push({
              id: ent.id,
              tipo: "atividade",
              titulo: "Entrega de Atividade",
              alunoNome: "Aluno Vinculado",
              dataEnvio: ent.entregue_em ? new Date(ent.entregue_em).toLocaleDateString("pt-BR") : "Recente",
            });
          }
        }

        if (spData && spData.length > 0) {
          for (const sp of spData) {
            pendenciasList.push({
              id: sp.id,
              tipo: "self_presentation",
              titulo: sp.titulo || "Self Presentation",
              alunoNome: sp.aluno_nome || "Aluno",
              dataEnvio: sp.created_at ? new Date(sp.created_at).toLocaleDateString("pt-BR") : "Recente",
            });
          }
        }

        setCorrecoesPendentes(pendenciasList);

        setIndicadores({
          turmasAtivas: turmasList.length,
          alunosVinculados: alunosCount,
          aulasSemana: aulasSemanaCount,
          presencasPendentes: aulasPassadas.length,
          atividadesPendentes: (entregasData || []).length,
          selfPresentationsPendentes: (spData || []).length,
        });
      } catch (err) {
        console.error("[Professor Dashboard] Erro ao carregar dados:", err);
      } finally {
        setLoading(false);
      }
    }

    carregarDashboard();
  }, [identity]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[50vh] gap-3">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
        <p className="text-sm font-medium text-slate-500">Carregando painel do professor...</p>
      </div>
    );
  }

  const primeiroNome = identity?.nomeCompleto?.split(" ")[0] || "Professor";

  return (
    <div className="space-y-6">
      {/* 1. Bloco de Boas-Vindas & Indicadores Rápidos */}
      <div className="rounded-3xl bg-gradient-to-r from-[#0F0C31] via-[#1A164B] to-[#2E1065] p-6 sm:p-8 text-white shadow-xl relative overflow-hidden border border-indigo-500/20">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 text-xs font-semibold text-[#EDB84E] backdrop-blur-md">
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Portal Docente • Método Paulo</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Olá, {primeiroNome}!
            </h1>
            <p className="text-sm text-indigo-200/80 max-w-xl">
              Aqui está o resumo pedagógico das suas turmas e os compromissos docentes do dia.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="bg-white/10 backdrop-blur-md rounded-2xl p-3 border border-white/10">
              <span className="text-xs text-indigo-200">Turmas Ativas</span>
              <p className="text-2xl font-bold text-white mt-1">{indicadores.turmasAtivas}</p>
            </div>
            <div className="bg-white/10 backdrop-blur-md rounded-2xl p-3 border border-white/10">
              <span className="text-xs text-indigo-200">Alunos Ativos</span>
              <p className="text-2xl font-bold text-white mt-1">{indicadores.alunosVinculados}</p>
            </div>
            <div className="bg-white/10 backdrop-blur-md rounded-2xl p-3 border border-white/10 col-span-2 sm:col-span-1">
              <span className="text-xs text-indigo-200">Aulas na Semana</span>
              <p className="text-2xl font-bold text-white mt-1">{indicadores.aulasSemana}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Grid Principal: 6 Blocos Estruturados (sem poluição visual) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Bloco 2: Próxima Aula */}
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200/80 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <span className="text-xs font-bold uppercase tracking-wider text-indigo-600 bg-indigo-50 px-2.5 py-1 rounded-md">
                Próximo Encontro
              </span>
              <Clock className="w-4 h-4 text-slate-400" aria-hidden="true" />
            </div>

            {proximaAula ? (
              <div className="space-y-3">
                <h3 className="text-lg font-bold text-slate-800">{proximaAula.titulo}</h3>
                <p className="text-sm text-slate-600 font-medium">Turma: {proximaAula.turmaNome}</p>
                <div className="flex items-center gap-2 text-xs text-slate-500 bg-slate-50 p-3 rounded-xl border border-slate-100">
                  <Calendar className="w-4 h-4 text-indigo-600 shrink-0" aria-hidden="true" />
                  <span>
                    {proximaAula.data} às {proximaAula.horario}
                  </span>
                </div>
              </div>
            ) : (
              <div className="py-6 text-center text-slate-400 text-sm">
                Nenhuma aula agendada para os próximos horários.
              </div>
            )}
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between">
            {proximaAula?.meetingUrl ? (
              <a
                href={proximaAula.meetingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-sm transition-colors"
              >
                <Video className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Abrir Zoom</span>
              </a>
            ) : proximaAula ? (
              <Link
                href="/professor/agenda"
                className="text-xs font-semibold text-indigo-600 hover:underline"
              >
                Adicionar Link do Zoom
              </Link>
            ) : null}

            <Link
              href="/professor/agenda"
              className="text-xs font-semibold text-slate-600 hover:text-indigo-600 flex items-center gap-1"
            >
              <span>Ver agenda</span>
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>

        {/* Bloco 3: Agenda de Hoje */}
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200/80">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-bold text-slate-800">Agenda de Hoje</h3>
            <span className="text-xs font-semibold text-slate-500">{aulasHoje.length} aula(s)</span>
          </div>

          {aulasHoje.length > 0 ? (
            <div className="space-y-3">
              {aulasHoje.map((aula) => (
                <div
                  key={aula.id}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between"
                >
                  <div>
                    <p className="text-xs font-bold text-slate-800">{aula.titulo}</p>
                    <p className="text-[11px] text-slate-500">
                      {aula.turmaNome} • {aula.horario}
                    </p>
                  </div>
                  {aula.meetingUrl ? (
                    <a
                      href={aula.meetingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1.5 text-indigo-600 hover:bg-indigo-50 rounded-lg"
                      title="Abrir Zoom"
                    >
                      <ExternalLink className="w-4 h-4" aria-hidden="true" />
                    </a>
                  ) : (
                    <span className="text-[10px] text-slate-400">Sem link</span>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="py-8 text-center text-slate-400 text-sm">
              Sem aulas programadas para hoje.
            </div>
          )}
        </div>

        {/* Bloco 4: Minhas Turmas */}
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200/80">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-base font-bold text-slate-800">Minhas Turmas</h3>
            <Link
              href="/professor/turmas"
              className="text-xs font-semibold text-indigo-600 hover:underline"
            >
              Ver todas
            </Link>
          </div>

          {minhasTurmas.length > 0 ? (
            <div className="space-y-2.5">
              {minhasTurmas.slice(0, 4).map((turma) => (
                <Link
                  key={turma.id}
                  href={`/professor/turmas/${turma.id}`}
                  className="p-3 rounded-xl hover:bg-slate-50 border border-transparent hover:border-slate-100 transition-all flex items-center justify-between group"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold text-xs">
                      {turma.nivel || "TP"}
                    </div>
                    <div>
                      <p className="text-xs font-bold text-slate-800 group-hover:text-indigo-600 transition-colors">
                        {turma.nome}
                      </p>
                      <p className="text-[11px] text-slate-500 capitalize">
                        {turma.modalidade} • {turma.totalAlunos} alunos
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-indigo-600 transition-colors" />
                </Link>
              ))}
            </div>
          ) : (
            <div className="py-8 text-center text-slate-400 text-sm">
              Nenhuma turma atribuída ao seu perfil docente.
            </div>
          )}
        </div>

        {/* Bloco 5: Correções Pendentes */}
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200/80 lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold text-slate-800">Correções Pendentes</h3>
              {(indicadores.atividadesPendentes > 0 || indicadores.selfPresentationsPendentes > 0) && (
                <span className="bg-amber-100 text-amber-800 text-[11px] font-bold px-2 py-0.5 rounded-full">
                  {indicadores.atividadesPendentes + indicadores.selfPresentationsPendentes}
                </span>
              )}
            </div>
            <Link
              href="/professor/atividades"
              className="text-xs font-semibold text-indigo-600 hover:underline"
            >
              Gerenciar
            </Link>
          </div>

          {correcoesPendentes.length > 0 ? (
            <div className="space-y-3">
              {correcoesPendentes.map((item) => (
                <div
                  key={`${item.tipo}-${item.id}`}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-600 flex items-center justify-center">
                      {item.tipo === "self_presentation" ? (
                        <Video className="w-4 h-4" />
                      ) : (
                        <FileCheck className="w-4 h-4" />
                      )}
                    </div>
                    <div>
                      <p className="text-xs font-bold text-slate-800">{item.titulo}</p>
                      <p className="text-[11px] text-slate-500">
                        {item.alunoNome} • Enviado em {item.dataEnvio}
                      </p>
                    </div>
                  </div>

                  <Link
                    href={
                      item.tipo === "self_presentation"
                        ? "/professor/self-presentation"
                        : "/professor/atividades"
                    }
                    className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-indigo-600 text-slate-700 hover:text-indigo-600 text-xs font-semibold transition-colors"
                  >
                    Avaliar
                  </Link>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-8 text-center text-slate-400 text-sm flex flex-col items-center gap-2">
              <CheckCircle className="w-6 h-6 text-emerald-500" aria-hidden="true" />
              <span>Nenhuma atividade ou apresentação aguardando correção!</span>
            </div>
          )}
        </div>

        {/* Bloco 6: Ações Rápidas */}
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200/80">
          <h3 className="text-base font-bold text-slate-800 mb-4">Ações Rápidas</h3>
          <div className="grid grid-cols-1 gap-2.5">
            <Link
              href="/professor/agenda?novo=true"
              className="flex items-center gap-3 p-3 rounded-xl bg-indigo-50/60 hover:bg-indigo-100/80 text-indigo-900 transition-colors"
            >
              <PlusCircle className="w-5 h-5 text-indigo-600 shrink-0" aria-hidden="true" />
              <div className="text-left">
                <p className="text-xs font-bold">Agendar Aula</p>
                <p className="text-[11px] text-indigo-700/80">Para uma de suas turmas</p>
              </div>
            </Link>

            <Link
              href="/professor/agenda"
              className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-800 transition-colors"
            >
              <Video className="w-5 h-5 text-slate-600 shrink-0" aria-hidden="true" />
              <div className="text-left">
                <p className="text-xs font-bold">Adicionar Link do Zoom</p>
                <p className="text-[11px] text-slate-500">Cadastre a sala virtual</p>
              </div>
            </Link>

            <Link
              href="/professor/agenda?filtro=passadas"
              className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-800 transition-colors"
            >
              <CheckCircle className="w-5 h-5 text-emerald-600 shrink-0" aria-hidden="true" />
              <div className="text-left">
                <p className="text-xs font-bold">Fazer Chamada</p>
                <p className="text-[11px] text-slate-500">Registrar presença de alunos</p>
              </div>
            </Link>

            <Link
              href="/professor/materiais?novo=true"
              className="flex items-center gap-3 p-3 rounded-xl bg-slate-50 hover:bg-slate-100 text-slate-800 transition-colors"
            >
              <BookOpen className="w-5 h-5 text-amber-600 shrink-0" aria-hidden="true" />
              <div className="text-left">
                <p className="text-xs font-bold">Publicar Material</p>
                <p className="text-[11px] text-slate-500">PDFs, áudios e links de apoio</p>
              </div>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
