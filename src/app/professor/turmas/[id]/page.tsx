"use client";

import React, { useState, useEffect, useCallback } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  Video,
  FileText,
  ChevronLeft,
  Plus,
  ExternalLink,
  AlertCircle,
} from "lucide-react";
import { useProfessorIdentity } from "../../ProfessorLayoutClient";
import { getBrowserSupabaseClient } from "@/lib/supabase/client";
import { utcToLocal } from "@/lib/dateUtils";
import { PresencaModal } from "@/components/admin/PresencaModal";
import { ProfessorAgendarAulaModal } from "@/components/professor/ProfessorAgendarAulaModal";
import { ProfessorZoomModal } from "@/components/professor/ProfessorZoomModal";
import { Aula } from "@/types";

interface TurmaInfo {
  id: string;
  nome: string;
  modalidade: string;
  nivel: string;
  dias_semana: string[];
  horario: string;
  status: string;
  descricao?: string;
}

interface AlunoMatriculado {
  id: string;
  nome_completo: string;
  email: string;
  telefone?: string;
  avatar_url?: string;
  nivel_operacional?: string;
  matriculadoEm: string;
  statusMatricula: string;
}

interface AulaItem {
  id: string;
  turma_id: string;
  professor_id: string;
  inicio_em: string;
  fim_em: string;
  titulo: string;
  status: Aula["status"];
  meeting_url?: string;
  tipo: string;
  observacoes?: string;
  created_at: string;
  data: string;
  horario: string;
  presencas_aulas?: Array<{
    id: string;
    aluno_id: string;
    status: string;
  }>;
}

interface MaterialItem {
  id: string;
  titulo: string;
  tipo: string;
  nivel_recomendado: string;
  status: string;
  data_publicacao: string;
  arquivo_url?: string;
  link_externo?: string;
}

interface AtividadeItem {
  id: string;
  titulo: string;
  tipo: string;
  nivel_recomendado: string;
  status: string;
  data_publicacao: string;
  prazo_entrega?: string;
}

export default function ProfessorTurmaDetalhePage() {
  const params = useParams();
  const turmaId = params.id as string;
  const identity = useProfessorIdentity();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [turma, setTurma] = useState<TurmaInfo | null>(null);
  const [alunos, setAlunos] = useState<AlunoMatriculado[]>([]);
  const [aulas, setAulas] = useState<AulaItem[]>([]);
  const [materiais, setMateriais] = useState<MaterialItem[]>([]);
  const [atividades, setAtividades] = useState<AtividadeItem[]>([]);

  // Modais
  const [isAgendarOpen, setIsAgendarOpen] = useState(false);
  const [presencaAula, setPresencaAula] = useState<Aula | null>(null);
  const [zoomModalAula, setZoomModalAula] = useState<{ id: string; url: string | null; turmaNome: string } | null>(null);

  const carregarTurma = useCallback(async () => {
    if (!identity?.professorId || !turmaId) {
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
      setError(null);
      const profId = identity.professorId;

      // 1. Carrega dados da turma com checagem de autorização
      const { data: turmaData, error: turmaError } = await supabase
        .from("turmas")
        .select("*")
        .eq("id", turmaId)
        .or(`professor_id.eq.${profId},professores_ids.cs.{${profId}}`)
        .single();

      if (turmaError || !turmaData) {
        setError("Turma não encontrada ou você não possui permissão para acessá-la.");
        setLoading(false);
        return;
      }

      setTurma(turmaData as TurmaInfo);

      // 2. Carrega alunos matriculados
      const { data: matriculasData } = await supabase
        .from("matriculas_turmas")
        .select(`
          aluno_id, status, matriculado_em,
          alunos ( id, nome_completo, email, telefone, avatar_url, nivel_operacional )
        `)
        .eq("turma_id", turmaId)
        .neq("status", "cancelada");

      interface RawMatItem {
        status: string;
        matriculado_em: string;
        alunos: {
          id: string;
          nome_completo: string;
          email: string;
          telefone?: string;
          avatar_url?: string;
          nivel_operacional?: string;
        } | null;
      }

      const alunosList = ((matriculasData || []) as unknown as RawMatItem[])
        .filter((m) => m.alunos !== null)
        .map((m) => ({
          ...m.alunos!,
          matriculadoEm: m.matriculado_em,
          statusMatricula: m.status,
        }));
      setAlunos(alunosList);

      // 3. Carrega aulas da turma
      const { data: aulasData } = await supabase
        .from("aulas")
        .select(`
          id, turma_id, professor_id, inicio_em, fim_em, titulo, status, meeting_url, tipo, observacoes, created_at,
          presencas_aulas ( id, aluno_id, status, justificativa, observacao_pedagogica )
        `)
        .eq("turma_id", turmaId)
        .order("inicio_em", { ascending: true });

      interface RawAulaItem {
        id: string;
        turma_id: string;
        professor_id: string;
        inicio_em: string;
        fim_em: string;
        titulo: string;
        status: Aula["status"];
        meeting_url?: string;
        tipo: string;
        observacoes?: string;
        created_at: string;
        presencas_aulas?: Array<{
          id: string;
          aluno_id: string;
          status: string;
        }>;
      }

      const aulasList = ((aulasData || []) as unknown as RawAulaItem[]).map((a) => {
        const { date, time } = utcToLocal(a.inicio_em);
        return {
          ...a,
          data: date,
          horario: time,
        };
      });
      setAulas(aulasList);

      // 4. Carrega materiais vinculados à turma
      const { data: materiaisData } = await supabase
        .from("materiais")
        .select("id, titulo, tipo, nivel_recomendado, status, data_publicacao, arquivo_url, link_externo")
        .eq("destino_tipo", "turma")
        .eq("destino_id", turmaId)
        .order("created_at", { ascending: false });

      setMateriais((materiaisData || []) as MaterialItem[]);

      // 5. Carrega atividades vinculadas à turma
      const { data: atividadesData } = await supabase
        .from("atividades")
        .select("id, titulo, tipo, nivel_recomendado, status, data_publicacao, prazo_entrega")
        .eq("destino_tipo", "turma")
        .eq("destino_id", turmaId)
        .order("created_at", { ascending: false });

      setAtividades((atividadesData || []) as AtividadeItem[]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Erro ao carregar turma");
    } finally {
      setLoading(false);
    }
  }, [identity?.professorId, turmaId]);

  useEffect(() => {
    carregarTurma();
  }, [carregarTurma]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] gap-2">
        <div className="h-7 w-7 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
        <p className="text-xs text-slate-500">Carregando detalhes da turma...</p>
      </div>
    );
  }

  if (error || !turma) {
    return (
      <div className="bg-white rounded-2xl p-8 max-w-lg mx-auto text-center border border-red-200 space-y-4">
        <AlertCircle className="w-10 h-10 text-red-500 mx-auto" aria-hidden="true" />
        <h2 className="text-base font-bold text-slate-900">Acesso Restrito</h2>
        <p className="text-xs text-slate-600">{error}</p>
        <Link
          href="/professor/turmas"
          className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-xl text-xs font-semibold hover:bg-indigo-700"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Voltar para Minhas Turmas</span>
        </Link>
      </div>
    );
  }

  const agoraUtc = new Date().toISOString();
  const proximasAulas = aulas.filter((a) => a.inicio_em >= agoraUtc && a.status === "agendada");
  const historicoAulas = aulas.filter((a) => a.inicio_em < agoraUtc || a.status !== "agendada");

  // Cálculo de Frequência da Turma
  let totalPresencasRegistradas = 0;
  let presencasPositivas = 0;
  for (const a of aulas) {
    if (a.presencas_aulas) {
      for (const p of a.presencas_aulas) {
        if (p.status !== "nao_registrado") {
          totalPresencasRegistradas++;
          if (p.status === "presente" || p.status === "justificado") {
            presencasPositivas++;
          }
        }
      }
    }
  }
  const frequenciaPorcentagem =
    totalPresencasRegistradas > 0
      ? Math.round((presencasPositivas / totalPresencasRegistradas) * 100)
      : null;

  return (
    <div className="space-y-6">
      {/* Top Breadcrumb */}
      <div>
        <Link
          href="/professor/turmas"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-indigo-600 mb-2 transition-colors"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Voltar para Turmas</span>
        </Link>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900">{turma.nome}</h1>
              <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider bg-indigo-100 text-indigo-800">
                {turma.nivel}
              </span>
              <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider bg-slate-100 text-slate-700">
                {turma.modalidade}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Horário: {turma.horario || "Não definido"} • Status: {turma.status}
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={() => setIsAgendarOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold rounded-xl shadow-xs transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>Agendar Aula</span>
            </button>
            <Link
              href={`/professor/materiais?turmaId=${turma.id}`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-slate-200 hover:border-indigo-500 text-slate-700 hover:text-indigo-600 text-xs font-semibold rounded-xl transition-colors"
            >
              <FileText className="w-4 h-4" />
              <span>Adicionar Material</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Grid de Resumo */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <span className="text-xs text-slate-500 font-medium">Alunos Matriculados</span>
          <p className="text-2xl font-bold text-slate-900 mt-1">{alunos.length}</p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <span className="text-xs text-slate-500 font-medium">Total de Aulas</span>
          <p className="text-2xl font-bold text-slate-900 mt-1">{aulas.length}</p>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs">
          <span className="text-xs text-slate-500 font-medium">Frequência Média</span>
          <p className="text-2xl font-bold text-slate-900 mt-1">
            {frequenciaPorcentagem !== null ? `${frequenciaPorcentagem}%` : "--"}
          </p>
        </div>
      </div>

      {/* Alunos Matriculados */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">Alunos Matriculados</h2>
          <span className="text-xs text-slate-500 font-medium">{alunos.length} aluno(s)</span>
        </div>

        {alunos.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
            {alunos.map((aluno) => (
              <Link
                key={aluno.id}
                href={`/professor/alunos/${aluno.id}`}
                className="p-3 rounded-xl border border-slate-100 hover:border-indigo-300 bg-slate-50/50 hover:bg-white transition-all flex items-center justify-between group"
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-700 font-bold text-xs flex items-center justify-center">
                    {aluno.nome_completo ? aluno.nome_completo.slice(0, 2).toUpperCase() : "AL"}
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-800 group-hover:text-indigo-600 transition-colors">
                      {aluno.nome_completo}
                    </p>
                    <p className="text-[11px] text-slate-500">{aluno.nivel_operacional || "A1"}</p>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-400 py-4 text-center">Nenhum aluno matriculado nesta turma.</p>
        )}
      </div>

      {/* Próximas Aulas & Histórico */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Próximas Aulas */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs space-y-4">
          <h2 className="text-base font-bold text-slate-900">Próximas Aulas</h2>

          {proximasAulas.length > 0 ? (
            <div className="space-y-3">
              {proximasAulas.map((aula) => (
                <div
                  key={aula.id}
                  className="p-3.5 rounded-xl border border-slate-100 bg-slate-50/50 flex items-center justify-between"
                >
                  <div>
                    <p className="text-xs font-bold text-slate-800">{aula.titulo}</p>
                    <p className="text-[11px] text-slate-500">
                      {aula.data} às {aula.horario}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {aula.meeting_url ? (
                      <a
                        href={aula.meeting_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-semibold flex items-center gap-1"
                      >
                        <Video className="w-3.5 h-3.5" />
                        <span>Zoom</span>
                      </a>
                    ) : (
                      <button
                        onClick={() =>
                          setZoomModalAula({
                            id: aula.id,
                            url: aula.meeting_url || null,
                            turmaNome: turma.nome,
                          })
                        }
                        className="text-xs text-indigo-600 font-semibold hover:underline"
                      >
                        + Zoom
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400 py-6 text-center">Nenhuma aula futura agendada.</p>
          )}
        </div>

        {/* Histórico de Aulas */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs space-y-4">
          <h2 className="text-base font-bold text-slate-900">Histórico de Aulas</h2>

          {historicoAulas.length > 0 ? (
            <div className="space-y-3 max-h-[320px] overflow-y-auto pr-1">
              {historicoAulas.map((aula) => (
                <div
                  key={aula.id}
                  className="p-3 rounded-xl border border-slate-100 bg-white flex items-center justify-between"
                >
                  <div>
                    <p className="text-xs font-bold text-slate-800">{aula.titulo}</p>
                    <p className="text-[11px] text-slate-500">
                      {aula.data} • {aula.status}
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      const aulaObj: Aula = {
                        id: aula.id,
                        turmaId: aula.turma_id,
                        professorId: aula.professor_id,
                        titulo: aula.titulo,
                        data: aula.data,
                        horario: aula.horario,
                        duracaoMinutos: 50,
                        status: aula.status,
                        meetingUrl: aula.meeting_url || undefined,
                        linkZoom: aula.meeting_url || undefined,
                        observacoes: aula.observacoes || undefined,
                        presencas: {},
                        dataCadastro: aula.created_at,
                      };
                      setPresencaAula(aulaObj);
                    }}
                    className="px-3 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition-colors"
                  >
                    Chamada
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400 py-6 text-center">Nenhuma aula anterior registrada.</p>
          )}
        </div>
      </div>

      {/* Materiais e Atividades da Turma */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Materiais */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Materiais da Turma</h2>
            <Link
              href={`/professor/materiais?turmaId=${turma.id}`}
              className="text-xs font-semibold text-indigo-600 hover:underline"
            >
              Ver todos
            </Link>
          </div>

          {materiais.length > 0 ? (
            <div className="space-y-2">
              {materiais.map((m) => (
                <div key={m.id} className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-slate-800">{m.titulo}</p>
                    <p className="text-[11px] text-slate-500 uppercase">{m.tipo}</p>
                  </div>
                  {m.arquivo_url || m.link_externo ? (
                    <a
                      href={m.arquivo_url || m.link_externo}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1.5 text-indigo-600 hover:bg-indigo-50 rounded-lg"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  ) : null}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400 py-4 text-center">Nenhum material publicado para esta turma.</p>
          )}
        </div>

        {/* Atividades */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900">Atividades da Turma</h2>
            <Link
              href={`/professor/atividades?turmaId=${turma.id}`}
              className="text-xs font-semibold text-indigo-600 hover:underline"
            >
              Ver todas
            </Link>
          </div>

          {atividades.length > 0 ? (
            <div className="space-y-2">
              {atividades.map((a) => (
                <div key={a.id} className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-slate-800">{a.titulo}</p>
                    <p className="text-[11px] text-slate-500 uppercase">{a.tipo}</p>
                  </div>
                  <span className="text-[10px] font-semibold text-slate-500 bg-white px-2 py-0.5 rounded-full border border-slate-200">
                    {a.status}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400 py-4 text-center">Nenhuma atividade criada para esta turma.</p>
          )}
        </div>
      </div>

      {/* Modal de Agendamento */}
      <ProfessorAgendarAulaModal
        isOpen={isAgendarOpen}
        professorId={identity?.professorId || ""}
        turmas={[turma]}
        onClose={() => setIsAgendarOpen(false)}
        onSuccess={carregarTurma}
      />

      {/* Modal de Zoom */}
      <ProfessorZoomModal
        isOpen={Boolean(zoomModalAula)}
        aulaId={zoomModalAula?.id || null}
        currentZoomUrl={zoomModalAula?.url}
        turmaNome={zoomModalAula?.turmaNome}
        onClose={() => setZoomModalAula(null)}
        onSuccess={carregarTurma}
      />

      {/* Modal de Chamada */}
      {presencaAula && (
        <PresencaModal
          isOpen={Boolean(presencaAula)}
          aula={presencaAula}
          onClose={() => setPresencaAula(null)}
          onSuccess={() => {
            setPresencaAula(null);
            carregarTurma();
          }}
        />
      )}
    </div>
  );
}
