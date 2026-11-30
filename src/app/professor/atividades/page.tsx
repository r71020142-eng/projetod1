"use client";

import React, { useState, useEffect, useCallback } from "react";
import {
  Plus,
  X,
  BookOpen,
  History,
  Copy,
  Layers,
  Sparkles,
} from "lucide-react";
import { useProfessorIdentity } from "../ProfessorLayoutClient";
import { getBrowserSupabaseClient } from "@/lib/supabase/client";
import {
  atividadeInterativaRepository,
  AtividadeDocenteResumo,
} from "@/data/atividadeInterativaRepository";

const NIVEIS_CEFR = ["A1", "A2", "B1", "B2", "C1", "C2"] as const;

const CATEGORIAS_PADRAO = [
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

interface QuestaoForm {
  id: string;
  tipo: "multipla_escolha" | "verdadeiro_falso" | "selecao_vocabulario" | "completar_frase";
  enunciado: string;
  alternativas: Array<{ id: string; texto: string }>;
  alternativaCorretaId: string;
  explicacao: string;
  pontos: number;
}

interface TentativaAlunoRow {
  id: string;
  aluno_nome?: string;
  exercicio_titulo?: string;
  numero_tentativa?: number;
  nota_final?: number;
  pontos_totais?: number;
  percentual_aproveitamento?: number;
  created_at: string;
  status?: string;
}

export default function ProfessorAtividadesPage() {
  const identity = useProfessorIdentity();
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"interativas" | "tentativas" | "entregas">("interativas");

  // Atividades Interativas (E1)
  const [atividadesInterativas, setAtividadesInterativas] = useState<AtividadeDocenteResumo[]>([]);
  const [tentativasAlunos, setTentativasAlunos] = useState<TentativaAlunoRow[]>([]);
  const [turmas, setTurmas] = useState<{ id: string; nome: string }[]>([]);
  const [alunosTurmas, setAlunosTurmas] = useState<{ id: string; nome: string; turmaId: string }[]>([]);

  // Modal Nova/Editar Atividade Interativa
  const [isModalAtividadeOpen, setIsModalAtividadeOpen] = useState(false);
  const [savingAtividade, setSavingAtividade] = useState(false);
  const [modalAtivError, setModalAtivError] = useState<string | null>(null);

  // Form Atividade Interativa
  const [formTitulo, setFormTitulo] = useState("");
  const [formDescricao, setFormDescricao] = useState("");
  const [formNivel, setFormNivel] = useState<string>("B1");
  const [formCategoria, setFormCategoria] = useState<string>("Conversação");
  const [formDestinoTipo, setFormDestinoTipo] = useState<"geral" | "turma" | "aluno">("turma");
  const [formDestinoTurmaId, setFormDestinoTurmaId] = useState("");
  const [formDestinoAlunoId, setFormDestinoAlunoId] = useState("");
  const [formTextoConteudo, setFormTextoConteudo] = useState("");
  const [formAudioUrl, setFormAudioUrl] = useState("");
  const [formInstrucoes, setFormInstrucoes] = useState("");
  const [formDicaPedagogica, setFormDicaPedagogica] = useState("");
  const [formTempoEstimado, setFormTempoEstimado] = useState(15);
  const [formLimiteTentativas, setFormLimiteTentativas] = useState(3);
  const [formStatus, setFormStatus] = useState<"rascunho" | "publicado" | "agendado" | "arquivado">("rascunho");
  const [formQuestoes, setFormQuestoes] = useState<QuestaoForm[]>([
    {
      id: "q-1",
      tipo: "multipla_escolha",
      enunciado: "Qual a forma gramatical correta para expressar uma ação rotineira?",
      alternativas: [
        { id: "alt-1-a", texto: "I am going to work everyday." },
        { id: "alt-1-b", texto: "I go to work everyday." },
        { id: "alt-1-c", texto: "I will went to work everyday." },
      ],
      alternativaCorretaId: "alt-1-b",
      explicacao: "Para hábitos e rotinas habituais, utiliza-se o Present Simple.",
      pontos: 2.5,
    },
  ]);

  // Modal Geração Assistida com IA
  const [gerandoIa, setGerandoIa] = useState(false);
  const [temaIa, setTemaIa] = useState("");

  // Modal Liberar Tentativa Adicional
  const [isModalExtraOpen, setIsModalExtraOpen] = useState(false);
  const [extraExercicioId, setExtraExercicioId] = useState("");
  const [extraAlunoId, setExtraAlunoId] = useState("");
  const [extraQuantidade, setExtraQuantidade] = useState(1);
  const [extraJustificativa, setExtraJustificativa] = useState("");
  const [savingExtra, setSavingExtra] = useState(false);
  const [extraError, setExtraError] = useState<string | null>(null);

  const carregarDados = useCallback(async () => {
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
        .select("id, nome")
        .or(`professor_id.eq.${profId},professores_ids.cs.{${profId}}`)
        .neq("status", "arquivada");

      const tList = turmasData || [];
      setTurmas(tList);
      if (tList.length > 0 && !formDestinoTurmaId) {
        setFormDestinoTurmaId(tList[0].id);
      }

      // 2. Carrega alunos vinculados às turmas do professor
      if (tList.length > 0) {
        const turmaIds = tList.map((t: { id: string }) => t.id);
        const { data: mats } = await supabase
          .from("matriculas_turmas")
          .select("aluno_id, turma_id, alunos(id, perfil_id, perfis(nome_completo))")
          .in("turma_id", turmaIds)
          .neq("status", "cancelada");

        const alunosMap: { id: string; nome: string; turmaId: string }[] = [];
        const matsList = mats as Array<{ aluno_id: string; turma_id: string; alunos?: { perfis?: { nome_completo?: string } } }> || [];
        matsList.forEach((m) => {
          if (m.alunos) {
            alunosMap.push({
              id: m.aluno_id,
              nome: m.alunos.perfis?.nome_completo || "Aluno",
              turmaId: m.turma_id,
            });
          }
        });
        setAlunosTurmas(alunosMap);
        if (alunosMap.length > 0 && !formDestinoAlunoId) {
          setFormDestinoAlunoId(alunosMap[0].id);
        }
      }

      // 3. Carrega atividades interativas do professor
      const ativs = await atividadeInterativaRepository.professorListar();
      setAtividadesInterativas(ativs);

      // 4. Carrega tentativas recentes dos alunos vinculados
      const { data: tTentativas } = await supabase
        .from("tentativas_exercicios")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50);

      setTentativasAlunos((tTentativas as unknown as TentativaAlunoRow[]) || []);
    } catch (err) {
      console.error("[Professor Atividades] Erro geral:", err);
    } finally {
      setLoading(false);
    }
  }, [identity?.professorId, formDestinoTurmaId, formDestinoAlunoId]);

  useEffect(() => {
    carregarDados();
  }, [carregarDados]);

  // Salva nova atividade interativa
  const handleSalvarAtividadeInterativa = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalAtivError(null);

    if (!formTitulo.trim()) {
      setModalAtivError("O título da atividade é obrigatório.");
      return;
    }
    if (formQuestoes.length === 0) {
      setModalAtivError("Adicione pelo menos 1 questão à atividade.");
      return;
    }

    setSavingAtividade(true);
    try {
      const supabase = getBrowserSupabaseClient();
      if (!supabase) throw new Error("Cliente Supabase indisponível");

      if (!identity?.professorId) {
        setModalAtivError("Identificação do professor não encontrada. Faça login novamente.");
        setSavingAtividade(false);
        return;
      }

      const profId = identity.professorId;
      const profNome = identity.nomeCompleto || "Professor";

      // Calcula pontuação total das questões
      const notaMax = formQuestoes.reduce((acc, curr) => acc + (Number(curr.pontos) || 1), 0);

      const payload = {
        titulo: formTitulo.trim(),
        descricao: formDescricao.trim() || null,
        nivel: formNivel,
        categoria: formCategoria,
        tipo: formQuestoes.some((q) => q.tipo === "multipla_escolha") ? "multipla_escolha" : "leitura_audio",
        destino_tipo: formDestinoTipo,
        destino_turma_id: formDestinoTipo === "turma" ? formDestinoTurmaId : null,
        destino_aluno_id: formDestinoTipo === "aluno" ? formDestinoAlunoId : null,
        texto_conteudo: formTextoConteudo.trim() || null,
        audio_url: formAudioUrl.trim() || null,
        instrucoes: formInstrucoes.trim() || null,
        dica_pedagogica: formDicaPedagogica.trim() || null,
        tempo_estimado_minutos: formTempoEstimado || 15,
        limite_tentativas: formLimiteTentativas || 3,
        status: formStatus,
        professor_id: profId,
        professor_nome: profNome,
        questoes: formQuestoes,
        nota_maxima: notaMax > 0 ? notaMax : 10.0,
        nota_minima_aprovacao: 7.0,
        versao: 1,
      };

      const { error } = await supabase.from("exercicios_interativos").insert(payload);
      if (error) throw error;

      setIsModalAtividadeOpen(false);
      resetForm();
      await carregarDados();
    } catch (err: unknown) {
      setModalAtivError((err as Error)?.message || "Erro ao salvar atividade.");
    } finally {
      setSavingAtividade(false);
    }
  };

  const resetForm = () => {
    setFormTitulo("");
    setFormDescricao("");
    setFormNivel("B1");
    setFormCategoria("Conversação");
    setFormDestinoTipo("turma");
    setFormTextoConteudo("");
    setFormAudioUrl("");
    setFormInstrucoes("");
    setFormDicaPedagogica("");
    setFormTempoEstimado(15);
    setFormLimiteTentativas(3);
    setFormStatus("rascunho");
  };

  // Criação de Nova Versão
  const handleCriarNovaVersao = async (id: string) => {
    if (!confirm("Deseja criar uma nova versão desta atividade? A nova versão nascerá como rascunho.")) {
      return;
    }
    const res = await atividadeInterativaRepository.criarNovaVersao(id);
    if (!res.success) {
      alert(res.error || "Erro ao criar nova versão.");
    } else {
      alert("Nova versão criada com sucesso em formato rascunho.");
      await carregarDados();
    }
  };

  // Duplicar Atividade
  const handleDuplicar = async (id: string) => {
    const res = await atividadeInterativaRepository.duplicar(id);
    if (!res.success) {
      alert(res.error || "Erro ao duplicar atividade.");
    } else {
      alert("Atividade duplicada com sucesso.");
      await carregarDados();
    }
  };

  // Liberar Tentativa Adicional
  const handleConcederTentativa = async (e: React.FormEvent) => {
    e.preventDefault();
    setExtraError(null);

    if (!extraExercicioId || !extraAlunoId || !extraJustificativa.trim()) {
      setExtraError("Selecione o exercício, o aluno e preencha a justificativa pedagógica.");
      return;
    }

    setSavingExtra(true);
    try {
      const res = await atividadeInterativaRepository.professorConcederTentativa(
        extraExercicioId,
        extraAlunoId,
        extraQuantidade,
        extraJustificativa.trim()
      );

      if (!res.success) {
        throw new Error(res.error || "Erro ao conceder tentativa.");
      }

      alert("Tentativa adicional liberada com sucesso para o aluno!");
      setIsModalExtraOpen(false);
      setExtraJustificativa("");
      await carregarDados();
    } catch (err: unknown) {
      setExtraError((err as Error)?.message || "Erro ao liberar tentativa.");
    } finally {
      setSavingExtra(false);
    }
  };

  // Geração Assistida com IA (reutiliza endpoint existente /api/admin/exercicios/gerar-conteudo)
  const handleGerarComIa = async () => {
    if (!temaIa.trim()) {
      alert("Digite o tema ou tópico da prática para a geração assistida.");
      return;
    }
    setGerandoIa(true);
    try {
      const res = await fetch("/api/admin/exercicios/gerar-conteudo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tema: temaIa.trim(),
          nivel: formNivel,
          quantidadeQuestoes: 4,
          tipoExercicio: "leitura_audio",
        }),
      });

      const data = await res.json();
      if (!data.success || !data.data) {
        alert(data.error || "Falha na geração assistida.");
        return;
      }

      // Preenche o formulário para revisão humana obrigatória
      const gerado = data.data;
      setFormTitulo(gerado.titulo || formTitulo);
      setFormTextoConteudo(gerado.texto || "");
      if (gerado.questoes && Array.isArray(gerado.questoes)) {
        setFormQuestoes(
          gerado.questoes.map((q: { enunciado?: string; alternativas?: Array<{ id?: string; texto?: string }>; alternativaCorretaId?: string; explicacao?: string }, i: number) => ({
            id: `q-ia-${i + 1}`,
            tipo: "multipla_escolha",
            enunciado: q.enunciado || `Questão ${i + 1}`,
            alternativas: (q.alternativas || []).map((alt) => ({
              id: alt.id || `alt-${i}-${Math.random()}`,
              texto: alt.texto || "",
            })),
            alternativaCorretaId: q.alternativaCorretaId || q.alternativas?.[0]?.id || "",
            explicacao: q.explicacao || "",
            pontos: 2.5,
          }))
        );
      }
      alert("Conteúdo gerado com sucesso! Revise todos os campos e questões antes de publicar.");
    } catch (err) {
      console.error("Erro na geração com IA:", err);
      alert("Erro ao conectar à ferramenta de geração assistida.");
    } finally {
      setGerandoIa(false);
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-16 animate-in fade-in duration-200">
      {/* Cabeçalho */}
      <div className="bg-card border border-border rounded-xl p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="p-1.5 bg-primary/10 text-primary rounded-md">
              <BookOpen className="w-5 h-5" aria-hidden="true" />
            </span>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Gestão de Atividades e Práticas
            </h1>
          </div>
          <p className="text-sm text-muted-foreground">
            Crie, publique, versione e acompanhe o desempenho das atividades interativas das suas turmas.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              resetForm();
              setIsModalAtividadeOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-primary text-primary-foreground text-sm font-bold rounded-lg hover:bg-primary/90 transition-colors shadow-sm min-h-[44px]"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Nova Atividade Interativa
          </button>
        </div>
      </div>

      {/* Navegação por Abas */}
      <div className="flex border-b border-border gap-2" role="tablist">
        <button
          role="tab"
          aria-selected={activeTab === "interativas"}
          onClick={() => setActiveTab("interativas")}
          className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors min-h-[44px] flex items-center gap-2 ${
            activeTab === "interativas"
              ? "border-primary text-primary font-bold"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <BookOpen className="w-4 h-4" aria-hidden="true" />
          Minhas Atividades ({atividadesInterativas.length})
        </button>
        <button
          role="tab"
          aria-selected={activeTab === "tentativas"}
          onClick={() => setActiveTab("tentativas")}
          className={`px-4 py-2.5 text-sm font-medium border-b-2 transition-colors min-h-[44px] flex items-center gap-2 ${
            activeTab === "tentativas"
              ? "border-primary text-primary font-bold"
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <History className="w-4 h-4" aria-hidden="true" />
          Tentativas & Desempenho dos Alunos
        </button>
      </div>

      {/* =================================================================== */}
      {/* ABA 1: MINHAS ATIVIDADES INTERATIVAS */}
      {/* =================================================================== */}
      {activeTab === "interativas" && (
        <div className="space-y-4">
          {loading ? (
            <div className="p-12 text-center text-muted-foreground bg-card border border-border rounded-xl">
              <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-3" />
              <p className="text-sm">Carregando atividades...</p>
            </div>
          ) : atividadesInterativas.length === 0 ? (
            <div className="p-12 text-center bg-card border border-border rounded-xl text-muted-foreground space-y-3">
              <BookOpen className="w-10 h-10 mx-auto text-muted-foreground/50" aria-hidden="true" />
              <h3 className="text-base font-semibold text-foreground">Nenhuma atividade cadastrada</h3>
              <p className="text-sm max-w-sm mx-auto">
                Crie sua primeira atividade interativa para atribuir às suas turmas ou alunos.
              </p>
              <button
                onClick={() => {
                  resetForm();
                  setIsModalAtividadeOpen(true);
                }}
                className="px-4 py-2 bg-primary text-primary-foreground text-sm font-bold rounded-lg min-h-[44px]"
              >
                Criar Atividade
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {atividadesInterativas.map((atv) => (
                <div
                  key={atv.id}
                  className="bg-card border border-border rounded-xl p-5 shadow-sm space-y-3 flex flex-col justify-between hover:border-primary/40 transition-all"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="px-2 py-0.5 text-xs font-bold rounded bg-primary/10 text-primary">
                          {atv.nivel}
                        </span>
                        <span className="text-xs px-2 py-0.5 rounded bg-muted text-muted-foreground">
                          {atv.categoria}
                        </span>
                      </div>

                      <span
                        className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                          atv.status === "publicado"
                            ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                            : atv.status === "agendado"
                            ? "bg-blue-500/10 text-blue-600 dark:text-blue-400"
                            : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                        }`}
                      >
                        {atv.status === "publicado"
                          ? "Publicada"
                          : atv.status === "agendado"
                          ? "Agendada"
                          : "Rascunho"}
                      </span>
                    </div>

                    <h3 className="font-bold text-base text-foreground line-clamp-2">
                      {atv.titulo}
                    </h3>

                    {atv.descricao && (
                      <p className="text-xs text-muted-foreground line-clamp-2">
                        {atv.descricao}
                      </p>
                    )}

                    <div className="text-xs text-muted-foreground space-y-1 pt-1">
                      <div className="flex items-center justify-between">
                        <span>Destino:</span>
                        <span className="font-medium text-foreground">
                          {atv.destinoTipo === "turma"
                            ? atv.destinoTurmaNome || "Turma"
                            : atv.destinoTipo === "aluno"
                            ? atv.destinoAlunoNome || "Aluno Individual"
                            : "Geral"}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span>Tentativas realizadas:</span>
                        <span className="font-medium text-foreground">{atv.totalTentativas}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span>Média da turma:</span>
                        <span className="font-semibold text-primary">{atv.mediaNota.toFixed(1)} / 10</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span>Versão:</span>
                        <span className="text-muted-foreground">v{atv.versao}</span>
                      </div>
                    </div>
                  </div>

                  {/* Ações da Atividade */}
                  <div className="pt-3 border-t border-border flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleCriarNovaVersao(atv.id)}
                      title="Criar nova versão a partir desta atividade"
                      className="px-2.5 py-1.5 text-xs font-semibold border border-border rounded-lg hover:bg-muted transition-colors flex items-center gap-1 min-h-[36px]"
                    >
                      <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                      Nova Versão
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDuplicar(atv.id)}
                      title="Duplicar atividade"
                      className="px-2.5 py-1.5 text-xs font-semibold border border-border rounded-lg hover:bg-muted transition-colors flex items-center gap-1 min-h-[36px]"
                    >
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      Duplicar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* ABA 2: TENTATIVAS & DESEMPENHO DOS ALUNOS */}
      {/* =================================================================== */}
      {activeTab === "tentativas" && (
        <div className="space-y-4">
          <div className="flex items-center justify-between bg-card border border-border rounded-xl p-4 shadow-sm">
            <div>
              <h2 className="font-bold text-base text-foreground">
                Tentativas Registradas das Suas Turmas
              </h2>
              <p className="text-xs text-muted-foreground">
                Consulte o aproveitamento individual e libere tentativas adicionais quando necessário.
              </p>
            </div>

            <button
              onClick={() => {
                setExtraExercicioId(atividadesInterativas[0]?.id || "");
                setIsModalExtraOpen(true);
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2 bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold rounded-lg transition-colors min-h-[44px]"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              Liberar Tentativa Adicional
            </button>
          </div>

          {tentativasAlunos.length === 0 ? (
            <div className="p-12 text-center bg-card border border-border rounded-xl text-muted-foreground">
              <History className="w-8 h-8 mx-auto mb-2 text-muted-foreground/50" aria-hidden="true" />
              <p className="text-sm">Nenhuma tentativa realizada pelos alunos até o momento.</p>
            </div>
          ) : (
            <div className="bg-card border border-border rounded-xl overflow-hidden shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-muted/50 border-b border-border text-muted-foreground font-semibold">
                    <tr>
                      <th className="p-3.5">Aluno</th>
                      <th className="p-3.5">Atividade</th>
                      <th className="p-3.5">Tentativa</th>
                      <th className="p-3.5">Status</th>
                      <th className="p-3.5">Nota Final</th>
                      <th className="p-3.5">Aproveitamento</th>
                      <th className="p-3.5">Data</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {tentativasAlunos.map((t) => (
                      <tr key={t.id} className="hover:bg-muted/20">
                        <td className="p-3.5 font-semibold text-foreground">
                          {t.aluno_nome || "Aluno"}
                        </td>
                        <td className="p-3.5 text-muted-foreground">
                          {t.exercicio_titulo || "Atividade"}
                        </td>
                        <td className="p-3.5 text-muted-foreground">
                          #{t.numero_tentativa || 1}
                        </td>
                        <td className="p-3.5">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                              t.status === "concluida"
                                ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                            }`}
                          >
                            {t.status === "concluida" ? "Concluída" : "Em andamento"}
                          </span>
                        </td>
                        <td className="p-3.5 font-bold text-foreground">
                          {Number(t.nota_final || 0).toFixed(1)} / 10
                        </td>
                        <td className="p-3.5 text-muted-foreground">
                          {t.percentual_aproveitamento || 0}%
                        </td>
                        <td className="p-3.5 text-muted-foreground">
                          {new Date(t.created_at).toLocaleDateString("pt-BR")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL: CRIAR / EDITAR ATIVIDADE INTERATIVA */}
      {/* =================================================================== */}
      {isModalAtividadeOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in"
        >
          <div className="bg-card border border-border rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h2 className="text-lg font-bold text-foreground">
                  Nova Atividade Interativa
                </h2>
                <p className="text-xs text-muted-foreground">
                  Preencha os dados pedagógicos e as questões para correção automática.
                </p>
              </div>
              <button
                onClick={() => setIsModalAtividadeOpen(false)}
                className="p-1.5 text-muted-foreground hover:text-foreground rounded-lg"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {/* Painel de Geração Assistida com IA */}
            <div className="p-4 bg-primary/5 border border-primary/20 rounded-xl space-y-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-primary" aria-hidden="true" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-primary">
                  Geração Assistida com IA (Opcional)
                </h3>
              </div>
              <p className="text-xs text-muted-foreground">
                Gere um rascunho de leitura e questões sobre qualquer tema para economizar tempo de preparação.
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Ex: Job interview vocabulary, Asking directions in London..."
                  value={temaIa}
                  onChange={(e) => setTemaIa(e.target.value)}
                  className="flex-1 px-3 py-1.5 text-xs bg-background border border-input rounded-lg focus:outline-none focus:ring-1 focus:ring-primary min-h-[38px]"
                />
                <button
                  type="button"
                  onClick={handleGerarComIa}
                  disabled={gerandoIa}
                  className="px-4 py-1.5 bg-primary text-primary-foreground text-xs font-semibold rounded-lg hover:bg-primary/90 disabled:opacity-50 min-h-[38px] shrink-0 inline-flex items-center gap-1.5"
                >
                  {gerandoIa ? "Gerando..." : "Gerar Rascunho"}
                </button>
              </div>
            </div>

            {modalAtivError && (
              <div className="p-3 bg-destructive/10 border border-destructive/20 text-destructive text-xs rounded-lg">
                {modalAtivError}
              </div>
            )}

            <form onSubmit={handleSalvarAtividadeInterativa} className="space-y-4 text-xs">
              {/* Título */}
              <div>
                <label className="font-semibold text-foreground block mb-1">
                  Título da Atividade *
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ex: Business Meeting Essentials"
                  value={formTitulo}
                  onChange={(e) => setFormTitulo(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-background border border-input rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>

              {/* Descrição */}
              <div>
                <label className="font-semibold text-foreground block mb-1">
                  Descrição Curta
                </label>
                <input
                  type="text"
                  placeholder="Ex: Pratique vocabulário de negociação e tomada de decisão."
                  value={formDescricao}
                  onChange={(e) => setFormDescricao(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-background border border-input rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>

              {/* Nível, Categoria e Destino */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-semibold text-foreground block mb-1">
                    Nível Operacional
                  </label>
                  <select
                    value={formNivel}
                    onChange={(e) => setFormNivel(e.target.value)}
                    className="w-full px-3 py-2 bg-background border border-input rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  >
                    {NIVEIS_CEFR.map((n) => (
                      <option key={n} value={n}>
                        Nível {n}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-foreground block mb-1">
                    Categoria
                  </label>
                  <select
                    value={formCategoria}
                    onChange={(e) => setFormCategoria(e.target.value)}
                    className="w-full px-3 py-2 bg-background border border-input rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  >
                    {CATEGORIAS_PADRAO.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-foreground block mb-1">
                    Destino da Prática
                  </label>
                  <select
                    value={formDestinoTipo}
                    onChange={(e) => setFormDestinoTipo(e.target.value as "geral" | "turma" | "aluno")}
                    className="w-full px-3 py-2 bg-background border border-input rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  >
                    <option value="turma">Minha Turma</option>
                    <option value="aluno">Aluno Específico</option>
                  </select>
                </div>
              </div>

              {/* Seleção de Turma ou Aluno */}
              {formDestinoTipo === "turma" && (
                <div>
                  <label className="font-semibold text-foreground block mb-1">
                    Selecione a Turma *
                  </label>
                  <select
                    value={formDestinoTurmaId}
                    onChange={(e) => setFormDestinoTurmaId(e.target.value)}
                    className="w-full px-3 py-2 bg-background border border-input rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  >
                    {turmas.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.nome}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {formDestinoTipo === "aluno" && (
                <div>
                  <label className="font-semibold text-foreground block mb-1">
                    Selecione o Aluno Vinculado *
                  </label>
                  <select
                    value={formDestinoAlunoId}
                    onChange={(e) => setFormDestinoAlunoId(e.target.value)}
                    className="w-full px-3 py-2 bg-background border border-input rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                  >
                    {alunosTurmas.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.nome}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Texto de Conteúdo */}
              <div>
                <label className="font-semibold text-foreground block mb-1">
                  Texto Principal de Leitura
                </label>
                <textarea
                  rows={4}
                  placeholder="Insira o texto para leitura e interpretação..."
                  value={formTextoConteudo}
                  onChange={(e) => setFormTextoConteudo(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-background border border-input rounded-lg focus:outline-none focus:ring-2 focus:ring-primary font-serif"
                />
              </div>

              {/* Áudio Opcional */}
              <div>
                <label className="font-semibold text-foreground block mb-1">
                  URL do Áudio (Opcional - HTTPS)
                </label>
                <input
                  type="url"
                  placeholder="https://...arquivo.mp3"
                  value={formAudioUrl}
                  onChange={(e) => setFormAudioUrl(e.target.value)}
                  className="w-full px-3 py-2 bg-background border border-input rounded-lg focus:outline-none focus:ring-2 focus:ring-primary"
                />
              </div>

              {/* Questões Cadastradas */}
              <div className="space-y-3 pt-2 border-t border-border">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-foreground">
                    Questões ({formQuestoes.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const nextNum = formQuestoes.length + 1;
                      setFormQuestoes([
                        ...formQuestoes,
                        {
                          id: `q-${nextNum}`,
                          tipo: "multipla_escolha",
                          enunciado: `Nova Questão ${nextNum}`,
                          alternativas: [
                            { id: `alt-${nextNum}-a`, texto: "Alternativa A" },
                            { id: `alt-${nextNum}-b`, texto: "Alternativa B" },
                          ],
                          alternativaCorretaId: `alt-${nextNum}-a`,
                          explicacao: "Explicação pedagógica da resposta correta.",
                          pontos: 2.5,
                        },
                      ]);
                    }}
                    className="px-3 py-1 bg-muted hover:bg-muted/80 text-foreground font-semibold rounded text-xs inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    Adicionar Questão
                  </button>
                </div>

                {formQuestoes.map((q, qIndex) => (
                  <div key={q.id} className="p-3 bg-muted/30 border border-border rounded-lg space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-primary">Questão {qIndex + 1}</span>
                      <button
                        type="button"
                        onClick={() => setFormQuestoes(formQuestoes.filter((_, i) => i !== qIndex))}
                        className="text-destructive hover:underline text-[11px]"
                      >
                        Remover
                      </button>
                    </div>

                    <input
                      type="text"
                      placeholder="Enunciado da questão..."
                      value={q.enunciado}
                      onChange={(e) => {
                        const copy = [...formQuestoes];
                        copy[qIndex].enunciado = e.target.value;
                        setFormQuestoes(copy);
                      }}
                      className="w-full px-2.5 py-1.5 bg-background border border-input rounded text-xs"
                    />

                    {/* Alternativas */}
                    <div className="space-y-1.5 pl-2 border-l-2 border-primary/30">
                      <span className="text-[11px] text-muted-foreground block font-semibold">
                        Alternativas (marque a correta):
                      </span>
                      {q.alternativas.map((alt, aIndex) => (
                        <div key={alt.id} className="flex items-center gap-2">
                          <input
                            type="radio"
                            name={`correta_${q.id}`}
                            checked={q.alternativaCorretaId === alt.id}
                            onChange={() => {
                              const copy = [...formQuestoes];
                              copy[qIndex].alternativaCorretaId = alt.id;
                              setFormQuestoes(copy);
                            }}
                            className="accent-primary"
                          />
                          <input
                            type="text"
                            value={alt.texto}
                            onChange={(e) => {
                              const copy = [...formQuestoes];
                              copy[qIndex].alternativas[aIndex].texto = e.target.value;
                              setFormQuestoes(copy);
                            }}
                            className="flex-1 px-2 py-1 bg-background border border-input rounded text-xs"
                          />
                        </div>
                      ))}
                    </div>

                    <input
                      type="text"
                      placeholder="Explicação pedagógica da resposta..."
                      value={q.explicacao}
                      onChange={(e) => {
                        const copy = [...formQuestoes];
                        copy[qIndex].explicacao = e.target.value;
                        setFormQuestoes(copy);
                      }}
                      className="w-full px-2.5 py-1.5 bg-background border border-input rounded text-xs text-muted-foreground"
                    />
                  </div>
                ))}
              </div>

              {/* Status da Publicação */}
              <div className="flex items-center justify-between pt-3 border-t border-border">
                <div className="flex items-center gap-2">
                  <label className="font-semibold text-foreground">Situação:</label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value as "rascunho" | "publicado" | "agendado" | "arquivado")}
                    className="px-2.5 py-1.5 bg-background border border-input rounded text-xs font-semibold"
                  >
                    <option value="rascunho">Salvar como Rascunho</option>
                    <option value="publicado">Publicar Imediatamente</option>
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsModalAtividadeOpen(false)}
                    className="px-4 py-2 border border-border rounded-lg text-xs font-semibold hover:bg-muted min-h-[40px]"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={savingAtividade}
                    className="px-5 py-2 bg-primary text-primary-foreground rounded-lg text-xs font-bold hover:bg-primary/90 disabled:opacity-50 min-h-[40px]"
                  >
                    {savingAtividade ? "Salvando..." : "Salvar Atividade"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL: LIBERAR TENTATIVA ADICIONAL */}
      {/* =================================================================== */}
      {isModalExtraOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in"
        >
          <div className="bg-card border border-border rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <h3 className="text-base font-bold text-foreground">
                Liberar Tentativa Adicional
              </h3>
              <button
                onClick={() => setIsModalExtraOpen(false)}
                className="p-1 text-muted-foreground hover:text-foreground rounded"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {extraError && (
              <div className="p-2.5 bg-destructive/10 border border-destructive/20 text-destructive rounded-lg">
                {extraError}
              </div>
            )}

            <form onSubmit={handleConcederTentativa} className="space-y-3">
              <div>
                <label className="font-semibold text-foreground block mb-1">
                  Atividade *
                </label>
                <select
                  value={extraExercicioId}
                  onChange={(e) => setExtraExercicioId(e.target.value)}
                  className="w-full px-3 py-2 bg-background border border-input rounded-lg"
                >
                  {atividadesInterativas.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.titulo} ({a.nivel})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-semibold text-foreground block mb-1">
                  Aluno Vinculado *
                </label>
                <select
                  value={extraAlunoId}
                  onChange={(e) => setExtraAlunoId(e.target.value)}
                  className="w-full px-3 py-2 bg-background border border-input rounded-lg"
                >
                  {alunosTurmas.map((al) => (
                    <option key={al.id} value={al.id}>
                      {al.nome}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="font-semibold text-foreground block mb-1">
                  Quantidade Adicional
                </label>
                <input
                  type="number"
                  min="1"
                  max="5"
                  value={extraQuantidade}
                  onChange={(e) => setExtraQuantidade(Number(e.target.value) || 1)}
                  className="w-full px-3 py-2 bg-background border border-input rounded-lg"
                />
              </div>

              <div>
                <label className="font-semibold text-foreground block mb-1">
                  Justificativa Pedagógica (Obrigatória para Auditoria) *
                </label>
                <textarea
                  rows={3}
                  required
                  placeholder="Ex: O aluno teve instabilidade técnica durante a realização ou solicitou reforço de fixação."
                  value={extraJustificativa}
                  onChange={(e) => setExtraJustificativa(e.target.value)}
                  className="w-full px-3 py-2 bg-background border border-input rounded-lg"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-border">
                <button
                  type="button"
                  onClick={() => setIsModalExtraOpen(false)}
                  className="px-4 py-2 border border-border rounded-lg font-semibold hover:bg-muted min-h-[40px]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingExtra}
                  className="px-5 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg font-bold disabled:opacity-50 min-h-[40px]"
                >
                  {savingExtra ? "Liberando..." : "Confirmar Liberação"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
