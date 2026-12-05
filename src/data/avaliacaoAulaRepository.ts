import { AvaliacaoAula, StatusAvaliacaoAula, OperationResult } from "@/types";
import { getAcademicAgendaDataSource } from "./repositoryFactory";
import { createClient as createBrowserSupabaseClient } from "@/lib/supabase/client";
import { utcToLocal } from "@/lib/dateUtils";

interface AulaComRelacoes {
  id: string;
  titulo?: string;
  inicio_em?: string;
  status?: string;
  turma_id?: string;
  professor_id?: string;
  turmas?: { id: string; nome: string } | null;
}

interface AvaliacaoDbRow {
  id: string;
  aula_id: string;
  aluno_id: string;
  professor_id: string | null;
  turma_id?: string | null;
  nota?: number | null;
  comentario?: string | null;
  status?: string | null;
  observacao_interna?: string | null;
  analisado_por?: string | null;
  analisado_em?: string | null;
  invalidado_por?: string | null;
  invalidado_em?: string | null;
  justificativa_invalidacao?: string | null;
  nota_aula?: number | null;
  opiniao_aula?: string | null;
  nota_professor?: number | null;
  opiniao_professor?: string | null;
  created_at: string;
  updated_at: string;
}

export interface AvaliacaoDetalhadaAdmin extends AvaliacaoAula {
  aulaTitulo?: string;
  aulaData?: string;
  aulaHorario?: string;
  turmaNome?: string;
  alunoNome?: string;
  alunoEmail?: string;
  professorNome?: string;
}

export interface MetricasAvaliacoesAdmin {
  total: number;
  mediaGeral: number;
  distribuicao: Record<1 | 2 | 3 | 4 | 5, number>;
  totalRequerAtencao: number;
  totalAnalisadas: number;
  totalPendentes: number;
  totalInvalidadas: number;
}

export interface AulaPendenteAvaliacao {
  aulaId: string;
  titulo: string;
  data: string;
  horario: string;
  turmaId?: string;
  turmaNome?: string;
  professorId?: string;
  professorNome?: string;
}

export interface AvaliacaoProfessorSanitizada {
  id: string;
  aula_id: string;
  turma_id: string | null;
  aula_titulo: string;
  aula_data: string;
  aula_horario: string;
  turma_nome: string;
  nota: number;
  comentario: string | null;
  created_at: string;
}

const LOCAL_STORAGE_KEY = "mtd_avaliacoes_aulas_v1";

function mapRowToAvaliacao(row: AvaliacaoDbRow): AvaliacaoAula {
  const notaVal =
    row.nota ??
    (row.nota_aula !== null && row.nota_aula !== undefined
      ? Math.max(1, Math.min(5, Math.round(row.nota_aula / 2)))
      : 5);
  const notaAulaVal = row.nota_aula ?? (row.nota ? row.nota * 2 : 10);
  const notaProfVal = row.nota_professor ?? (row.nota ? row.nota * 2 : 10);
  const comentarioVal = row.comentario ?? row.opiniao_aula ?? undefined;

  return {
    id: row.id,
    aulaId: row.aula_id,
    alunoId: row.aluno_id,
    professorId: row.professor_id || undefined,
    turmaId: row.turma_id || undefined,
    nota: notaVal,
    comentario: comentarioVal || undefined,
    status:
      (row.status as StatusAvaliacaoAula) ||
      (notaVal <= 2 ? "requer_atencao" : "pendente_analise"),
    observacaoInterna: row.observacao_interna || undefined,
    analisadoPor: row.analisado_por || undefined,
    analisadoEm: row.analisado_em || undefined,
    invalidadoPor: row.invalidado_por || undefined,
    invalidadoEm: row.invalidado_em || undefined,
    justificativaInvalidacao: row.justificativa_invalidacao || undefined,
    notaAula: notaAulaVal,
    opiniaoAula: row.opiniao_aula || comentarioVal || undefined,
    notaProfessor: notaProfVal,
    opiniaoProfessor: row.opiniao_professor || undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function loadFromLocalStorage(): AvaliacaoAula[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as AvaliacaoAula[];
  } catch {
    return [];
  }
}

function saveToLocalStorage(list: AvaliacaoAula[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(list));
    window.dispatchEvent(
      new CustomEvent("mtd_avaliacoes_aulas_updated", { detail: { count: list.length } })
    );
  } catch (err) {
    console.error("Erro ao salvar avaliação de aula no localStorage:", err);
  }
}

function notifyMutation() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("mtd_avaliacoes_aulas_updated"));
  }
}

export const avaliacaoAulaRepository = {
  async obterPorAulaEAluno(aulaId: string, alunoId?: string): Promise<AvaliacaoAula | null> {
    if (!aulaId) return null;
    const dataSource = getAcademicAgendaDataSource();

    if (dataSource === "local") {
      const list = loadFromLocalStorage();
      return list.find((a) => a.aulaId === aulaId && (!alunoId || a.alunoId === alunoId)) || null;
    }

    try {
      const client = createBrowserSupabaseClient();
      if (!client) {
        const list = loadFromLocalStorage();
        return list.find((a) => a.aulaId === aulaId && (!alunoId || a.alunoId === alunoId)) || null;
      }

      let query = client
        .from("avaliacoes_aulas")
        .select("*")
        .eq("aula_id", aulaId);

      if (alunoId && alunoId.trim()) {
        query = query.eq("aluno_id", alunoId.trim());
      }

      const { data, error } = await query.maybeSingle();

      if (error || !data) return null;
      return mapRowToAvaliacao(data as AvaliacaoDbRow);
    } catch {
      return null;
    }
  },

  async listarPorAula(aulaId: string): Promise<AvaliacaoAula[]> {
    const dataSource = getAcademicAgendaDataSource();

    if (dataSource === "local") {
      const list = loadFromLocalStorage();
      return list.filter((a) => a.aulaId === aulaId);
    }

    try {
      const client = createBrowserSupabaseClient();
      if (!client) {
        const list = loadFromLocalStorage();
        return list.filter((a) => a.aulaId === aulaId);
      }

      const { data, error } = await client
        .from("avaliacoes_aulas")
        .select("*")
        .eq("aula_id", aulaId)
        .order("created_at", { ascending: false });

      if (error || !data) return [];
      return data.map((row: AvaliacaoDbRow) => mapRowToAvaliacao(row));
    } catch {
      return [];
    }
  },

  async listarPorProfessor(professorId: string): Promise<AvaliacaoAula[]> {
    const dataSource = getAcademicAgendaDataSource();

    if (dataSource === "local") {
      const list = loadFromLocalStorage();
      return list.filter((a) => a.professorId === professorId && a.status !== "invalidada");
    }

    try {
      const client = createBrowserSupabaseClient();
      if (!client) {
        const list = loadFromLocalStorage();
        return list.filter((a) => a.professorId === professorId && a.status !== "invalidada");
      }

      // Consulta sanitizada via RPC SECURITY DEFINER (anonimato real sem expor aluno_id)
      const { data, error } = await client.rpc("listar_avaliacoes_professor");

      if (error || !data) {
        return [];
      }

      const rows = data as AvaliacaoProfessorSanitizada[];
      return rows.map((r) => ({
        id: r.id,
        aulaId: r.aula_id,
        alunoId: "", // Estritamente anônimo
        professorId,
        turmaId: r.turma_id || undefined,
        nota: r.nota,
        comentario: r.comentario || undefined,
        status: "analisada" as StatusAvaliacaoAula,
        notaAula: r.nota * 2,
        notaProfessor: r.nota * 2,
        opiniaoAula: r.comentario || undefined,
        createdAt: r.created_at,
      }));
    } catch {
      return [];
    }
  },

  async listarAvaliacoesProfessorSanitizadas(): Promise<AvaliacaoProfessorSanitizada[]> {
    try {
      const client = createBrowserSupabaseClient();
      if (!client) return [];
      const { data, error } = await client.rpc("listar_avaliacoes_professor");
      if (error || !data) return [];
      return data as AvaliacaoProfessorSanitizada[];
    } catch {
      return [];
    }
  },

  async listarPorAluno(alunoId: string): Promise<AvaliacaoAula[]> {
    const dataSource = getAcademicAgendaDataSource();

    if (dataSource === "local") {
      const list = loadFromLocalStorage();
      return list.filter((a) => a.alunoId === alunoId);
    }

    try {
      const client = createBrowserSupabaseClient();
      if (!client) {
        const list = loadFromLocalStorage();
        return list.filter((a) => a.alunoId === alunoId);
      }

      const { data, error } = await client
        .from("avaliacoes_aulas")
        .select("*")
        .eq("aluno_id", alunoId)
        .order("created_at", { ascending: false });

      if (error || !data) return [];
      return data.map((row: AvaliacaoDbRow) => mapRowToAvaliacao(row));
    } catch {
      return [];
    }
  },

  /**
   * Avalia uma aula pelo aluno usando a RPC segura avaliar_aula.
   */
  async avaliarAula(params: {
    aulaId: string;
    alunoId?: string;
    nota: number;
    comentario?: string;
  }): Promise<OperationResult<AvaliacaoAula>> {
    if (!Number.isInteger(params.nota) || params.nota < 1 || params.nota > 5) {
      return { success: false, error: "A nota da avaliação deve ser um número inteiro de 1 a 5 estrelas." };
    }

    const dataSource = getAcademicAgendaDataSource();

    if (dataSource === "local") {
      const list = loadFromLocalStorage();
      const existing = list.find((a) => a.aulaId === params.aulaId);
      if (existing) {
        return { success: false, error: "Esta aula já foi avaliada anteriormente." };
      }

      const nova: AvaliacaoAula = {
        id: `aval-${Date.now()}`,
        aulaId: params.aulaId,
        alunoId: "aluno-local",
        nota: params.nota,
        comentario: params.comentario?.trim() || undefined,
        status: params.nota <= 2 ? "requer_atencao" : "pendente_analise",
        notaAula: params.nota * 2,
        opiniaoAula: params.comentario?.trim() || undefined,
        notaProfessor: params.nota * 2,
        opiniaoProfessor: params.comentario?.trim() || undefined,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      list.unshift(nova);
      saveToLocalStorage(list);
      notifyMutation();
      return { success: true, data: nova };
    }

    try {
      const client = createBrowserSupabaseClient();
      if (!client) {
        throw new Error("Cliente Supabase não disponível");
      }

      const { data, error } = await client.rpc("avaliar_aula", {
        p_aula_id: params.aulaId,
        p_nota: params.nota,
        p_comentario: params.comentario?.trim() || null,
      });

      if (error) {
        console.error("[avaliacaoAulaRepository.avaliarAula] Erro RPC:", error);
        return { success: false, error: error.message || "Erro ao registrar avaliação." };
      }

      // Busca a avaliação completa recém gravada
      const resolvedAlunoId = (data as { aluno_id?: string })?.aluno_id || params.alunoId || undefined;
      const novaAv = await this.obterPorAulaEAluno(params.aulaId, resolvedAlunoId);
      notifyMutation();

      return {
        success: true,
        data: novaAv || {
          id: (data as { id?: string })?.id || `aval-${Date.now()}`,
          aulaId: params.aulaId,
          alunoId: resolvedAlunoId || "",
          nota: params.nota,
          comentario: params.comentario?.trim() || undefined,
          status: params.nota <= 2 ? "requer_atencao" : "pendente_analise",
          notaAula: params.nota * 2,
          notaProfessor: params.nota * 2,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      };
    } catch (err: unknown) {
      console.error("[avaliacaoAulaRepository.avaliarAula] Falha:", err);
      return { success: false, error: err instanceof Error ? err.message : "Erro desconhecido ao salvar avaliação." };
    }
  },

  /**
   * Identifica aulas concluídas pendentes de avaliação para o aluno atual.
   */
  async listarPendentesParaAluno(alunoId: string): Promise<AulaPendenteAvaliacao[]> {
    if (!alunoId) return [];

    try {
      const client = createBrowserSupabaseClient();
      if (!client) return [];

      // 1. Busca presenças confirmadas em aulas concluídas + professores vinculados em paralelo
      const [{ data: presencas, error: presencasErr }, { data: linkedProfs }, { data: avaliadas }] =
        await Promise.all([
          client
            .from("presencas_aulas")
            .select(`
              aula_id,
              status,
              aulas (
                id,
                titulo,
                inicio_em,
                status,
                turma_id,
                professor_id,
                turmas ( id, nome )
              )
            `)
            .eq("aluno_id", alunoId)
            .eq("status", "presente"),
          client.rpc("listar_professores_vinculados_aluno", { p_aluno_id: alunoId }),
          client
            .from("avaliacoes_aulas")
            .select("aula_id")
            .eq("aluno_id", alunoId),
        ]);

      if (presencasErr || !presencas) return [];

      const profMap = new Map(
        ((linkedProfs || []) as Array<{ id: string; nome_completo: string }>).map((pr) => [
          pr.id,
          pr.nome_completo,
        ])
      );

      const avaliadasSet = new Set((avaliadas || []).map((a: { aula_id: string }) => a.aula_id));

      const pendentes: AulaPendenteAvaliacao[] = [];

      for (const p of presencas) {
        const aula = p.aulas as unknown as AulaComRelacoes | null;
        if (!aula || aula.status !== "concluida") continue;
        if (avaliadasSet.has(aula.id)) continue;

        const localDateTime = aula.inicio_em ? utcToLocal(aula.inicio_em) : { date: "", time: "" };

        pendentes.push({
          aulaId: aula.id,
          titulo: aula.titulo || "Aula Concluída",
          data: localDateTime.date,
          horario: localDateTime.time,
          turmaId: aula.turma_id || undefined,
          turmaNome: aula.turmas?.nome || undefined,
          professorId: aula.professor_id || undefined,
          professorNome: aula.professor_id ? profMap.get(aula.professor_id) : undefined,
        });
      }

      // Ordena por data decrescente
      return pendentes.sort((a, b) => (b.data + b.horario).localeCompare(a.data + a.horario));
    } catch (err) {
      console.warn("[avaliacaoAulaRepository.listarPendentesParaAluno] Erro:", err);
      return [];
    }
  },

  /**
   * Analisar avaliação (Admin)
   */
  async analisarAvaliacao(avaliacaoId: string, observacao?: string): Promise<OperationResult<AvaliacaoAula>> {
    try {
      const client = createBrowserSupabaseClient();
      if (!client) throw new Error("Cliente Supabase não disponível");

      const { error } = await client.rpc("analisar_avaliacao_aula", {
        p_avaliacao_id: avaliacaoId,
        p_observacao: observacao?.trim() || null,
      });

      if (error) {
        return { success: false, error: error.message };
      }

      notifyMutation();
      return { success: true };
    } catch (err: unknown) {
      return { success: false, error: err instanceof Error ? err.message : "Erro ao analisar avaliação." };
    }
  },

  /**
   * Invalidar avaliação com justificativa obrigatória (Admin)
   */
  async invalidarAvaliacao(avaliacaoId: string, justificativa: string): Promise<OperationResult<AvaliacaoAula>> {
    if (!justificativa || justificativa.trim().length < 3) {
      return { success: false, error: "A justificativa de invalidação é obrigatória (mínimo 3 caracteres)." };
    }

    try {
      const client = createBrowserSupabaseClient();
      if (!client) throw new Error("Cliente Supabase não disponível");

      const { error } = await client.rpc("invalidar_avaliacao_aula", {
        p_avaliacao_id: avaliacaoId,
        p_justificativa: justificativa.trim(),
      });

      if (error) {
        return { success: false, error: error.message };
      }

      notifyMutation();
      return { success: true };
    } catch (err: unknown) {
      return { success: false, error: err instanceof Error ? err.message : "Erro ao invalidar avaliação." };
    }
  },

  /**
   * Salvar legado (mantido para compatibilidade)
   */
  async salvar(
    dados: Omit<AvaliacaoAula, "id" | "createdAt">
  ): Promise<OperationResult<AvaliacaoAula>> {
    const notaCanon = dados.nota || Math.max(1, Math.min(5, Math.round((dados.notaAula || 10) / 2)));
    return this.avaliarAula({
      aulaId: dados.aulaId,
      nota: notaCanon,
      comentario: dados.comentario || dados.opiniaoAula || undefined,
    });
  },

  async calcularMediaProfessor(professorId: string): Promise<{
    mediaAula: number;
    mediaProfessor: number;
    totalAvaliacoes: number;
    distribuicao: Record<1 | 2 | 3 | 4 | 5, number>;
  }> {
    const list = await this.listarPorProfessor(professorId);
    const validas = list.filter((a) => a.status !== "invalidada");

    const distribuicao: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };

    if (validas.length === 0) {
      return { mediaAula: 0, mediaProfessor: 0, totalAvaliacoes: 0, distribuicao };
    }

    let somaEstrelas = 0;
    for (const a of validas) {
      const n = (a.nota >= 1 && a.nota <= 5 ? a.nota : 5) as 1 | 2 | 3 | 4 | 5;
      distribuicao[n] = (distribuicao[n] || 0) + 1;
      somaEstrelas += n;
    }

    const media = Number((somaEstrelas / validas.length).toFixed(1));

    return {
      mediaAula: media * 2,
      mediaProfessor: media,
      totalAvaliacoes: validas.length,
      distribuicao,
    };
  },
};
