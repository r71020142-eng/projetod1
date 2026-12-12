import { getBrowserSupabaseClient } from "@/lib/supabase/client";

export interface VocabularioItem {
  termo: string;
  traducao?: string;
  contexto?: string;
}

export interface AtividadeAlunoResumo {
  id: string;
  titulo: string;
  descricao: string;
  instrucoes: string;
  tipo: string;
  nivel: string;
  categoria: string;
  imagemCapaUrl?: string;
  textoConteudo?: string;
  audioUrl?: string;
  audioNome?: string;
  audioDuracaoSegundos?: number;
  questoes: QuestaoSanitizada[];
  vocabularioDestacado: VocabularioItem[];
  dicaPedagogica?: string;
  tempoEstimadoMinutos?: number;
  dataPublicacao?: string;
  versao: number;
  limiteTentativas: number;
  destinoTipo: "geral" | "turma" | "aluno";
  destinoTurmaId?: string;
  destinoAlunoId?: string;
  professorNome?: string;
  tentativasRealizadas: number;
  tentativasExtras: number;
  tentativasRestantes: number;
  melhorNota: number;
  melhorPercentual: number;
  ultimaNota: number;
  statusAluno: "pendente" | "em_andamento" | "concluida";
  tentativaAtivaId?: string;
}

export interface QuestaoSanitizada {
  id: string;
  tipo?: string;
  enunciado: string;
  pontos: number;
  ordem?: number;
  alternativas: Array<{
    id: string;
    texto: string;
  }>;
}

export interface RespostaResultadoQuestao {
  questaoId: string;
  alternativaEscolhidaId?: string;
  alternativaCorretaId: string;
  correta: boolean;
  pontosObtidos: number;
  pontosTotais: number;
  explicacao: string;
}

export interface ResultadoTentativa {
  id: string;
  exercicioId: string;
  status: "concluida";
  concluidaEm: string;
  tempoGastoSegundos: number;
  totalQuestoes: number;
  totalAcertos: number;
  totalErros: number;
  pontosObtidos: number;
  pontosTotais: number;
  notaFinal: number;
  percentualAproveitamento: number;
  aprovado: boolean;
  respostas: RespostaResultadoQuestao[];
}

export interface FeedbackImediatoQuestao {
  questaoId: string;
  alternativaEscolhidaId: string;
  alternativaCorretaId: string;
  correta: boolean;
  explicacao: string;
}

export interface TentativaAtivaInfo {
  id: string;
  exercicioId: string;
  numeroTentativa: number;
  status: "em_andamento";
  respostasSalvas: Record<string, string>;
  respostasCorrigidasParciais?: Record<string, FeedbackImediatoQuestao>;
  politicaGabarito?: "imediato" | "apos_tentativa";
  tempoGastoSegundos: number;
  questoes: QuestaoSanitizada[];
  iniciadaEm: string;
}

export interface AtividadeDocenteResumo {
  id: string;
  titulo: string;
  descricao: string;
  tipo: string;
  nivel: string;
  categoria: string;
  imagemCapaUrl?: string;
  status: "rascunho" | "publicado" | "agendado" | "arquivado";
  versao: number;
  limiteTentativas: number;
  destinoTipo: "geral" | "turma" | "aluno";
  destinoTurmaId?: string;
  destinoTurmaNome?: string;
  destinoAlunoId?: string;
  destinoAlunoNome?: string;
  dataPublicacao?: string;
  totalTentativas: number;
  alunosDistintos: number;
  mediaNota: number;
  taxaAprovacao: number;
  createdAt: string;
}

export const atividadeInterativaRepository = {
  /**
   * Lista todas as atividades disponíveis para o aluno autenticado (RPC com gabarito mascarado)
   */
  async listarParaAluno(): Promise<AtividadeAlunoResumo[]> {
    const supabase = getBrowserSupabaseClient();
    if (!supabase) return [];

    const { data, error } = await supabase.rpc("listar_atividades_aluno");
    if (error || !data) {
      console.error("[atividadeInterativaRepository] Erro ao listar atividades do aluno:", error);
      return [];
    }

    return (data as Array<Record<string, unknown>>).map((r) => ({
      id: r.id as string,
      titulo: r.titulo as string,
      descricao: (r.descricao as string) || "",
      instrucoes: (r.instrucoes as string) || "",
      tipo: r.tipo as string,
      nivel: r.nivel as string,
      categoria: (r.categoria as string) || "Geral",
      imagemCapaUrl: (r.imagem_capa_url as string) || undefined,
      textoConteudo: (r.texto_conteudo as string) || undefined,
      audioUrl: (r.audio_url as string) || undefined,
      audioNome: (r.audio_nome as string) || undefined,
      audioDuracaoSegundos: (r.audio_duracao_segundos as number) || undefined,
      questoes: Array.isArray(r.questoes) ? (r.questoes as QuestaoSanitizada[]) : [],
      vocabularioDestacado: Array.isArray(r.vocabulario_destacado) ? (r.vocabulario_destacado as VocabularioItem[]) : [],
      dicaPedagogica: (r.dica_pedagogica as string) || undefined,
      tempoEstimadoMinutos: (r.tempo_estimado_minutos as number) || 15,
      dataPublicacao: (r.data_publicacao as string) || undefined,
      versao: (r.versao as number) || 1,
      limiteTentativas: (r.limite_tentativas as number) || 3,
      destinoTipo: (r.destino_tipo as "geral" | "turma" | "aluno") || "geral",
      destinoTurmaId: (r.destino_turma_id as string) || undefined,
      destinoAlunoId: (r.destino_aluno_id as string) || undefined,
      professorNome: (r.professor_nome as string) || undefined,
      tentativasRealizadas: Number(r.tentativas_realizadas || 0),
      tentativasExtras: Number(r.tentativas_extras || 0),
      tentativasRestantes: Number(r.tentativas_restantes ?? 3),
      melhorNota: Number(r.melhor_nota || 0),
      melhorPercentual: Number(r.melhor_percentual || 0),
      ultimaNota: Number(r.ultima_nota || 0),
      statusAluno: (r.status_aluno as "pendente" | "em_andamento" | "concluida") || "pendente",
      tentativaAtivaId: (r.tentativa_ativa_id as string) || undefined,
    }));
  },

  /**
   * Obtém detalhes de uma atividade específica para realização pelo aluno
   */
  async obterParaAluno(id: string): Promise<AtividadeAlunoResumo | null> {
    const supabase = getBrowserSupabaseClient();
    if (!supabase) return null;

    const { data, error } = await supabase.rpc("obter_detalhes_atividade_aluno", { p_id: id });
    if (error || !data || data.length === 0) {
      console.error("[atividadeInterativaRepository] Erro ao obter detalhes da atividade:", error);
      return null;
    }

    const r = data[0];
    return {
      id: r.id,
      titulo: r.titulo,
      descricao: r.descricao || "",
      instrucoes: r.instrucoes || "",
      tipo: r.tipo,
      nivel: r.nivel,
      categoria: r.categoria || "Geral",
      imagemCapaUrl: r.imagem_capa_url || undefined,
      textoConteudo: r.texto_conteudo || undefined,
      audioUrl: r.audio_url || undefined,
      audioNome: r.audio_nome || undefined,
      audioDuracaoSegundos: r.audio_duracao_segundos || undefined,
      questoes: Array.isArray(r.questoes) ? r.questoes : [],
      vocabularioDestacado: Array.isArray(r.vocabulario_destacado) ? r.vocabulario_destacado : [],
      dicaPedagogica: r.dica_pedagogica || undefined,
      tempoEstimadoMinutos: r.tempo_estimado_minutos || 15,
      dataPublicacao: r.data_publicacao || undefined,
      versao: r.versao || 1,
      limiteTentativas: r.limite_tentativas || 3,
      destinoTipo: r.destino_tipo || "geral",
      destinoTurmaId: r.destino_turma_id || undefined,
      destinoAlunoId: r.destino_aluno_id || undefined,
      professorNome: r.professor_nome || undefined,
      tentativasRealizadas: Number(r.tentativas_realizadas || 0),
      tentativasExtras: Number(r.tentativas_extras || 0),
      tentativasRestantes: Number(r.tentativas_restantes ?? 3),
      melhorNota: Number(r.melhor_nota || 0),
      melhorPercentual: 0,
      ultimaNota: 0,
      statusAluno: (r.status_aluno as "pendente" | "em_andamento" | "concluida") || "pendente",
      tentativaAtivaId: r.tentativa_ativa_id || undefined,
    };
  },

  /**
   * Inicia ou recupera uma tentativa ativa (sem gabarito no payload)
   */
  async iniciarTentativa(exercicioId: string): Promise<{ success: boolean; data?: TentativaAtivaInfo; error?: string }> {
    const supabase = getBrowserSupabaseClient();
    if (!supabase) return { success: false, error: "Cliente Supabase indisponível." };

    const { data, error } = await supabase.rpc("iniciar_tentativa_atividade", { p_exercicio_id: exercicioId });
    if (error || !data) {
      return { success: false, error: error?.message || "Não foi possível iniciar a tentativa." };
    }

    return {
      success: true,
      data: {
        id: data.id,
        exercicioId: data.exercicio_id,
        numeroTentativa: data.numero_tentativa,
        status: "em_andamento",
        respostasSalvas: data.respostas_salvas || {},
        respostasCorrigidasParciais: data.respostas_corrigidas_parciais || {},
        politicaGabarito:
          data.politica_gabarito === "imediato" ? "imediato" : "apos_tentativa",
        tempoGastoSegundos: data.tempo_gasto_segundos || 0,
        questoes: Array.isArray(data.questoes) ? data.questoes : [],
        iniciadaEm: data.iniciada_em,
      },
    };
  },

  /**
   * Verifica imediatamente uma única questão (somente exercícios com politica_gabarito = 'imediato')
   */
  async verificarRespostaImediato(
    tentativaId: string,
    questaoId: string,
    alternativaId: string
  ): Promise<{ success: boolean; data?: FeedbackImediatoQuestao; error?: string }> {
    const supabase = getBrowserSupabaseClient();
    if (!supabase) return { success: false, error: "Cliente Supabase indisponível." };

    const { data, error } = await supabase.rpc("verificar_resposta_exercicio_imediato", {
      p_tentativa_id: tentativaId,
      p_questao_id: questaoId,
      p_alternativa_id: alternativaId,
    });

    if (error || !data) {
      return {
        success: false,
        error: error?.message || "Não foi possível verificar esta resposta.",
      };
    }

    return {
      success: true,
      data: {
        questaoId: data.questaoId,
        alternativaEscolhidaId: data.alternativaEscolhidaId,
        alternativaCorretaId: data.alternativaCorretaId,
        correta: Boolean(data.correta),
        explicacao: data.explicacao || "",
      },
    };
  },

  /**
   * Salva o rascunho das respostas durante a execução
   */
  async salvarProgresso(tentativaId: string, respostas: Record<string, string>, tempoSegundos: number): Promise<boolean> {
    const supabase = getBrowserSupabaseClient();
    if (!supabase) return false;

    const { data, error } = await supabase.rpc("salvar_progresso_tentativa_atividade", {
      p_tentativa_id: tentativaId,
      p_respostas: respostas,
      p_tempo_gasto_segundos: tempoSegundos,
    });

    return !error && Boolean(data);
  },

  /**
   * Conclui a tentativa no backend: realiza a correção oficial, calcula nota e libera gabarito
   */
  async concluirTentativa(
    tentativaId: string,
    respostas: Record<string, string>,
    tempoSegundos: number
  ): Promise<{ success: boolean; data?: ResultadoTentativa; error?: string }> {
    const supabase = getBrowserSupabaseClient();
    if (!supabase) return { success: false, error: "Cliente Supabase indisponível." };

    const { data, error } = await supabase.rpc("concluir_tentativa_atividade", {
      p_tentativa_id: tentativaId,
      p_respostas: respostas,
      p_tempo_gasto_segundos: tempoSegundos,
    });

    if (error || !data) {
      return { success: false, error: error?.message || "Erro ao concluir e corrigir tentativa." };
    }

    return {
      success: true,
      data: {
        id: data.id,
        exercicioId: data.exercicio_id,
        status: "concluida",
        concluidaEm: data.concluida_em,
        tempoGastoSegundos: data.tempo_gasto_segundos,
        totalQuestoes: data.total_questoes,
        totalAcertos: data.total_acertos,
        totalErros: data.total_erros,
        pontosObtidos: Number(data.pontos_obtidos),
        pontosTotais: Number(data.pontos_totais),
        notaFinal: Number(data.nota_final),
        percentualAproveitamento: Number(data.percentual_aproveitamento),
        aprovado: Boolean(data.aprovado),
        respostas: Array.isArray(data.respostas) ? data.respostas : [],
      },
    };
  },

  /**
   * Lista o histórico de tentativas do aluno
   */
  async listarHistoricoAluno(): Promise<Array<Record<string, unknown>>> {
    const supabase = getBrowserSupabaseClient();
    if (!supabase) return [];

    const { data, error } = await supabase
      .from("tentativas_exercicios")
      .select(`
        id,
        exercicio_id,
        exercicio_titulo,
        exercicio_nivel,
        numero_tentativa,
        iniciada_em,
        concluida_em,
        tempo_gasto_segundos,
        status,
        total_questoes,
        total_acertos,
        total_erros,
        nota_final,
        percentual_aproveitamento,
        aprovado,
        respostas
      `)
      .order("created_at", { ascending: false });

    if (error || !data) return [];
    return data as Array<Record<string, unknown>>;
  },

  /**
   * Gestão pelo professor: lista todas as atividades do docente com métricas consolidadas
   */
  async professorListar(): Promise<AtividadeDocenteResumo[]> {
    const supabase = getBrowserSupabaseClient();
    if (!supabase) return [];

    const { data, error } = await supabase.rpc("professor_listar_atividades");
    if (error || !data) {
      console.error("[atividadeInterativaRepository] Erro professor_listar_atividades:", error);
      return [];
    }

    return (data as Array<Record<string, unknown>>).map((r) => ({
      id: r.id as string,
      titulo: r.titulo as string,
      descricao: (r.descricao as string) || "",
      tipo: r.tipo as string,
      nivel: r.nivel as string,
      categoria: (r.categoria as string) || "Geral",
      imagemCapaUrl: (r.imagem_capa_url as string) || undefined,
      status: (r.status as "publicado" | "rascunho" | "agendado" | "arquivado") || "rascunho",
      versao: (r.versao as number) || 1,
      limiteTentativas: (r.limite_tentativas as number) || 3,
      destinoTipo: (r.destino_tipo as "geral" | "turma" | "aluno") || "geral",
      destinoTurmaId: (r.destino_turma_id as string) || undefined,
      destinoTurmaNome: (r.destino_turma_nome as string) || undefined,
      destinoAlunoId: (r.destino_aluno_id as string) || undefined,
      destinoAlunoNome: (r.destino_aluno_nome as string) || undefined,
      dataPublicacao: (r.data_publicacao as string) || undefined,
      totalTentativas: Number(r.total_tentativas || 0),
      alunosDistintos: Number(r.alunos_distintos || 0),
      mediaNota: Number(r.media_nota || 0),
      taxaAprovacao: Number(r.taxa_aprovacao || 0),
      createdAt: r.created_at as string,
    }));
  },

  /**
   * Professor concede tentativa adicional com justificativa pedagógica
   */
  async professorConcederTentativa(
    exercicioId: string,
    alunoId: string,
    quantidade: number,
    justificativa: string
  ): Promise<{ success: boolean; error?: string }> {
    const supabase = getBrowserSupabaseClient();
    if (!supabase) return { success: false, error: "Cliente indisponível." };

    const { error } = await supabase.rpc("professor_conceder_tentativa_adicional", {
      p_exercicio_id: exercicioId,
      p_aluno_id: alunoId,
      p_quantidade: quantidade,
      p_justificativa: justificativa,
    });

    if (error) {
      return { success: false, error: error.message };
    }
    return { success: true };
  },

  /**
   * Cria nova versão a partir de uma atividade com tentativas
   */
  async criarNovaVersao(exercicioId: string): Promise<{ success: boolean; novaId?: string; error?: string }> {
    const supabase = getBrowserSupabaseClient();
    if (!supabase) return { success: false, error: "Cliente indisponível." };

    const { data, error } = await supabase.rpc("criar_nova_versao_atividade", {
      p_exercicio_id: exercicioId,
    });

    if (error) {
      return { success: false, error: error.message };
    }
    return { success: true, novaId: data };
  },

  /**
   * Duplica uma atividade
   */
  async duplicar(exercicioId: string): Promise<{ success: boolean; novaId?: string; error?: string }> {
    const supabase = getBrowserSupabaseClient();
    if (!supabase) return { success: false, error: "Cliente indisponível." };

    const { data, error } = await supabase.rpc("duplicar_atividade", {
      p_exercicio_id: exercicioId,
    });

    if (error) {
      return { success: false, error: error.message };
    }
    return { success: true, novaId: data };
  },
};
