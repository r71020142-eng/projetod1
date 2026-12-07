"use client";

import React, { useState, useEffect } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import {
  CheckCircle,
  ChevronLeft,
  Save,
  AlertCircle,
  MessageSquare,
} from "lucide-react";
import { useProfessorIdentity } from "../../ProfessorLayoutClient";
import { getBrowserSupabaseClient } from "@/lib/supabase/client";
import { utcToLocal } from "@/lib/dateUtils";
import {
  calculateAgeFromBirthDate,
  mergeSobreAlunoIntoBiografia,
} from "@/lib/student/studentProfileUtils";

interface AlunoDetailRow {
  id: string;
  nome_completo: string;
  avatar_url: string | null;
  nivel_operacional: string | null;
  objetivo: string | null;
  idioma_desejado: string | null;
  idade: number | null;
  data_nascimento: string | null;
  profissao: string | null;
  sobre_aluno: string | null;
  interesses: string | null;
  biografia: string | null;
}

interface TurmaVinculadaRow {
  id: string;
  nome: string;
  modalidade: string | null;
  nivel: string | null;
}

interface PresencaHistoricoRow {
  presencaId: string;
  aulaId: string;
  titulo: string;
  data: string;
  horario: string;
  statusPresenca: string;
  justificativa?: string | null;
  observacaoPedagogica?: string | null;
}

interface AtividadeEntregueRow {
  id: string;
  atividade_id: string;
  status: string;
  entregue_em: string;
  pontuacao: number | null;
  feedback: string | null;
  atividades: {
    id: string;
    titulo: string;
    tipo: string;
    pontuacao_maxima: number | null;
  } | null;
}

interface SelfPresentationRow {
  id: string;
  titulo: string;
  idioma_avaliado: string;
  status: string;
  data_gravacao: string | null;
  link_video: string | null;
  avaliacao: {
    pronuncia?: number;
    fluencia?: number;
    gramatica?: number;
    parecer?: string;
  } | null;
}

export default function ProfessorAlunoDetalhePage() {
  const params = useParams();
  const alunoId = params.id as string;
  const identity = useProfessorIdentity();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [aluno, setAluno] = useState<AlunoDetailRow | null>(null);
  const [turmas, setTurmas] = useState<TurmaVinculadaRow[]>([]);
  const [historicoAulas, setHistoricoAulas] = useState<PresencaHistoricoRow[]>([]);
  const [atividadesEntregues, setAtividadesEntregues] = useState<AtividadeEntregueRow[]>([]);
  const [selfPresentations, setSelfPresentations] = useState<SelfPresentationRow[]>([]);
  const [observacaoPedagogica, setObservacaoPedagogica] = useState("");
  const [salvandoObs, setSalvandoObs] = useState(false);
  const [sucessoObs, setSucessoObs] = useState(false);

  useEffect(() => {
    async function carregarAluno() {
      if (!identity?.professorId || !alunoId) {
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

        // 1. Valida se o aluno está vinculado a alguma turma do professor
        const { data: hasVinculo, error: rpcError } = await supabase.rpc(
          "professor_has_aluno",
          { p_aluno_id: alunoId }
        );

        if (rpcError || !hasVinculo) {
          setError("Aluno não encontrado ou você não possui permissão para visualizar sua ficha pedagógica.");
          setLoading(false);
          return;
        }

        // 2. Consulta dados do aluno (RLS assegura apenas campos autorizados)
        const { data: alunoData, error: alunoError } = await supabase
          .from("alunos")
          .select("id, nome_completo, avatar_url, nivel_operacional, objetivo, idioma_desejado, idade, data_nascimento, profissao, sobre_aluno, interesses, biografia")
          .eq("id", alunoId)
          .single();

        if (alunoError || !alunoData) {
          setError("Erro ao carregar dados do aluno.");
          setLoading(false);
          return;
        }
        setAluno(alunoData as AlunoDetailRow);

        // 3. Consulta turmas compartilhadas com o professor
        const { data: matriculasData } = await supabase
          .from("matriculas_turmas")
          .select(`
            turma_id, status, matriculado_em,
            turmas ( id, nome, modalidade, nivel )
          `)
          .eq("aluno_id", alunoId)
          .neq("status", "cancelada");

        interface RawMatriculaItem {
          turma_id: string;
          status: string;
          matriculado_em: string;
          turmas: TurmaVinculadaRow | null;
        }

        const rawMatriculas = (matriculasData || []) as unknown as RawMatriculaItem[];
        const turmasList: TurmaVinculadaRow[] = rawMatriculas
          .map((m) => m.turmas)
          .filter((t): t is TurmaVinculadaRow => t !== null);
        setTurmas(turmasList);

        const turmasIds = turmasList.map((t) => t.id);

        // 4. Histórico de aulas e presenças relacionadas ao professor
        if (turmasIds.length > 0) {
          const { data: presencasData } = await supabase
            .from("presencas_aulas")
            .select(`
              id, aula_id, status, justificativa, observacao_pedagogica, registrado_em,
              aulas ( id, titulo, inicio_em, fim_em, status, meeting_url, turma_id )
            `)
            .eq("aluno_id", alunoId);

          interface RawPresencaItem {
            id: string;
            aula_id: string;
            status: string;
            justificativa: string | null;
            observacao_pedagogica: string | null;
            registrado_em: string;
            aulas: {
              id: string;
              titulo: string;
              inicio_em: string;
              fim_em: string;
              status: string;
              meeting_url: string | null;
              turma_id: string;
            } | null;
          }

          const rawPresencas = (presencasData || []) as unknown as RawPresencaItem[];
          const aulasDoAluno: PresencaHistoricoRow[] = rawPresencas
            .filter((p) => p.aulas !== null && turmasIds.includes(p.aulas.turma_id))
            .map((p) => {
              const { date, time } = utcToLocal(p.aulas!.inicio_em);
              return {
                presencaId: p.id,
                aulaId: p.aulas!.id,
                titulo: p.aulas!.titulo,
                data: date,
                horario: time,
                statusPresenca: p.status,
                justificativa: p.justificativa,
                observacaoPedagogica: p.observacao_pedagogica,
              };
            });

          setHistoricoAulas(aulasDoAluno);
        }

        // 5. Atividades e entregas do aluno
        const { data: entregasData } = await supabase
          .from("entregas_atividades")
          .select(`
            id, atividade_id, status, entregue_em, pontuacao, feedback,
            atividades ( id, titulo, tipo, pontuacao_maxima )
          `)
          .eq("aluno_id", alunoId)
          .order("created_at", { ascending: false });

        setAtividadesEntregues((entregasData || []) as unknown as AtividadeEntregueRow[]);

        // 6. Self Presentations do aluno
        const { data: spData } = await supabase
          .from("self_presentations")
          .select("id, titulo, idioma_avaliado, status, data_gravacao, link_video, avaliacao")
          .eq("aluno_id", alunoId)
          .order("created_at", { ascending: false });

        setSelfPresentations((spData || []) as unknown as SelfPresentationRow[]);

        // 7. Observações Pedagógicas
        const { data: dadosPedag } = await supabase
          .from("alunos_dados_pedagogicos")
          .select("observacoes_pedagogicas")
          .eq("aluno_id", alunoId)
          .maybeSingle();

        if (dadosPedag?.observacoes_pedagogicas) {
          setObservacaoPedagogica(dadosPedag.observacoes_pedagogicas);
        }
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Erro inesperado.");
      } finally {
        setLoading(false);
      }
    }

    carregarAluno();
  }, [identity, alunoId]);

  const handleSalvarObservacao = async () => {
    const supabase = getBrowserSupabaseClient();
    if (!supabase || !alunoId) return;

    setSalvandoObs(true);
    setSucessoObs(false);
    try {
      const { data: existing } = await supabase
        .from("alunos_dados_pedagogicos")
        .select("id")
        .eq("aluno_id", alunoId)
        .maybeSingle();

      if (existing?.id) {
        await supabase
          .from("alunos_dados_pedagogicos")
          .update({
            observacoes_pedagogicas: observacaoPedagogica,
            updated_at: new Date().toISOString(),
          })
          .eq("id", existing.id);
      } else {
        await supabase.from("alunos_dados_pedagogicos").insert({
          aluno_id: alunoId,
          observacoes_pedagogicas: observacaoPedagogica,
        });
      }

      setSucessoObs(true);
      setTimeout(() => setSucessoObs(false), 3000);
    } catch (err: unknown) {
      alert(err instanceof Error ? err.message : "Erro ao salvar observação pedagógica.");
    } finally {
      setSalvandoObs(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] gap-2">
        <div className="h-7 w-7 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
        <p className="text-xs text-slate-500">Carregando ficha pedagógica do aluno...</p>
      </div>
    );
  }

  if (error || !aluno) {
    return (
      <div className="bg-white rounded-2xl p-8 max-w-lg mx-auto text-center border border-red-200 space-y-4">
        <AlertCircle className="w-10 h-10 text-red-500 mx-auto" aria-hidden="true" />
        <h2 className="text-base font-bold text-slate-900">Acesso Restrito</h2>
        <p className="text-xs text-slate-600">{error}</p>
        <Link
          href="/professor/alunos"
          className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-xl text-xs font-semibold hover:bg-indigo-700"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Voltar para Meus Alunos</span>
        </Link>
      </div>
    );
  }

  // Estatística de Presença
  const aulasValidas = historicoAulas.filter((a) => a.statusPresenca !== "nao_registrado");
  const presencasPositivas = aulasValidas.filter(
    (a) => a.statusPresenca === "presente" || a.statusPresenca === "justificado"
  ).length;
  const frequenciaPorcentagem =
    aulasValidas.length > 0 ? Math.round((presencasPositivas / aulasValidas.length) * 100) : null;

  return (
    <div className="space-y-6">
      {/* Breadcrumb */}
      <div>
        <Link
          href="/professor/alunos"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-indigo-600 mb-2 transition-colors"
        >
          <ChevronLeft className="w-4 h-4" />
          <span>Voltar para Meus Alunos</span>
        </Link>

        {/* Ficha Principal do Aluno */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="relative w-16 h-16 rounded-full overflow-hidden bg-gradient-to-tr from-indigo-700 to-indigo-500 text-white font-bold text-xl flex items-center justify-center shrink-0 shadow-md">
              {aluno.avatar_url ? (
                <Image src={aluno.avatar_url} alt={aluno.nome_completo} fill className="object-cover" />
              ) : (
                <span>{aluno.nome_completo.slice(0, 2).toUpperCase()}</span>
              )}
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900">{aluno.nome_completo}</h1>
                <span className="text-xs font-bold px-2.5 py-0.5 rounded-full uppercase bg-indigo-50 text-indigo-700">
                  Nível {aluno.nivel_operacional || "A1"}
                </span>
              </div>
              <p className="text-xs text-slate-600 italic">
                Objetivo: {aluno.objetivo || "Comunicação e fluência profissional"}
              </p>
              <div className="flex flex-wrap gap-2 text-[11px] text-slate-500 pt-1">
                {aluno.profissao && <span>Profissão: {aluno.profissao}</span>}
                {turmas.length > 0 && (
                  <span>
                    • Turmas: {turmas.map((t) => t.nome).join(", ")}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-4 border-t md:border-t-0 md:border-l border-slate-100 pt-3 md:pt-0 md:pl-6 text-center">
            <div>
              <span className="text-xs text-slate-400 block font-medium">Frequência</span>
              <span className="text-xl font-extrabold text-slate-900">
                {frequenciaPorcentagem !== null ? `${frequenciaPorcentagem}%` : "--"}
              </span>
            </div>
            <div>
              <span className="text-xs text-slate-400 block font-medium">Aulas Concluídas</span>
              <span className="text-xl font-extrabold text-slate-900">{aulasValidas.length}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Background do Aluno (Perfil Pedagógico) */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">Background do Aluno</h2>
          <span className="text-[11px] font-medium text-slate-400">Informações informadas no cadastro</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
              Idade
            </span>
            <span className="text-slate-800 font-medium mt-0.5 block">
              {(() => {
                const idadeCalc = calculateAgeFromBirthDate(aluno.data_nascimento, aluno.idade);
                return idadeCalc !== null ? `${idadeCalc} anos` : "Não informado";
              })()}
            </span>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
              Profissão
            </span>
            <span className="text-slate-800 font-medium mt-0.5 block">
              {aluno.profissao || "Não informado"}
            </span>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
              Objetivo no Idioma
            </span>
            <span className="text-slate-800 font-medium mt-0.5 block">
              {aluno.objetivo || "Não informado"}
            </span>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
              Idioma que deseja aprender
            </span>
            <span className="text-slate-800 font-medium mt-0.5 block">
              {aluno.idioma_desejado || "Não informado"}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
              Interesses
            </span>
            <p className="text-slate-700 leading-relaxed">
              {aluno.interesses || "Nenhum interesse informado."}
            </p>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-100 space-y-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
              Biografia
            </span>
            <p className="text-slate-700 leading-relaxed whitespace-pre-wrap">
              {mergeSobreAlunoIntoBiografia(aluno.sobre_aluno, aluno.biografia) ||
                "Nenhuma biografia informada."}
            </p>
          </div>
        </div>
      </div>

      {/* Observação Pedagógica Própria do Professor */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <MessageSquare className="w-5 h-5 text-indigo-600" aria-hidden="true" />
            <h2 className="text-base font-bold text-slate-900">Parecer e Observações Pedagógicas</h2>
          </div>
          {sucessoObs && (
            <span className="text-xs font-semibold text-emerald-600 flex items-center gap-1">
              <CheckCircle className="w-4 h-4" />
              Observação salva!
            </span>
          )}
        </div>

        <p className="text-xs text-slate-500">
          Registre aqui observações de desenvolvimento, pontos fortes, pronúncia e planos de estudo do aluno.
        </p>

        <textarea
          rows={3}
          value={observacaoPedagogica}
          onChange={(e) => setObservacaoPedagogica(e.target.value)}
          placeholder="Ex: Excelente avanço em vocabulário técnico. Focar em entonação e tempos verbais no passado..."
          className="w-full rounded-xl border border-slate-300 p-3 text-xs text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
        />

        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleSalvarObservacao}
            disabled={salvandoObs}
            className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-semibold rounded-xl shadow-xs transition-colors"
          >
            <Save className="w-4 h-4" />
            <span>{salvandoObs ? "Salvando..." : "Salvar Observação"}</span>
          </button>
        </div>
      </div>

      {/* Histórico de Aulas & Presenças */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs space-y-4">
        <h2 className="text-base font-bold text-slate-900">Histórico de Aulas e Presença</h2>

        {historicoAulas.length > 0 ? (
          <div className="space-y-2">
            {historicoAulas.map((aula, i) => (
              <div
                key={i}
                className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div>
                  <p className="font-bold text-slate-800">{aula.titulo}</p>
                  <p className="text-[11px] text-slate-500">
                    {aula.data} às {aula.horario}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                      aula.statusPresenca === "presente"
                        ? "bg-emerald-100 text-emerald-800"
                        : aula.statusPresenca === "justificado"
                        ? "bg-blue-100 text-blue-800"
                        : aula.statusPresenca === "ausente"
                        ? "bg-red-100 text-red-800"
                        : "bg-slate-200 text-slate-700"
                    }`}
                  >
                    {aula.statusPresenca}
                  </span>
                  {aula.justificativa && (
                    <span className="text-[11px] text-slate-500 italic">
                      ({aula.justificativa})
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-slate-400 py-4 text-center">Nenhum registro de aula para este aluno.</p>
        )}
      </div>

      {/* Atividades e Self Presentations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Atividades Entregues */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs space-y-4">
          <h2 className="text-base font-bold text-slate-900">Atividades Práticas</h2>

          {atividadesEntregues.length > 0 ? (
            <div className="space-y-2">
              {atividadesEntregues.map((ent) => (
                <div key={ent.id} className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-bold text-slate-800">{ent.atividades?.titulo || "Atividade"}</p>
                    <p className="text-[11px] text-slate-500 capitalize">{ent.status}</p>
                  </div>
                  {ent.pontuacao !== null && (
                    <span className="font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md">
                      Nota: {ent.pontuacao}
                    </span>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400 py-4 text-center">Nenhuma atividade entregue ainda.</p>
          )}
        </div>

        {/* Self Presentations */}
        <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs space-y-4">
          <h2 className="text-base font-bold text-slate-900">Self Presentations</h2>

          {selfPresentations.length > 0 ? (
            <div className="space-y-2">
              {selfPresentations.map((sp) => (
                <div key={sp.id} className="p-3 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-between text-xs">
                  <div>
                    <p className="font-bold text-slate-800">{sp.titulo || "Self Presentation"}</p>
                    <p className="text-[11px] text-slate-500 uppercase">{sp.idioma_avaliado || "Inglês"} • {sp.status}</p>
                  </div>
                  {sp.link_video && (
                    <a
                      href={sp.link_video}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-1 bg-white border border-slate-200 hover:border-indigo-600 text-indigo-600 rounded-lg text-xs font-semibold"
                    >
                      Assistir
                    </a>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-400 py-4 text-center">Nenhuma apresentação submetida.</p>
          )}
        </div>
      </div>
    </div>
  );
}
