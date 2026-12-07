import { getGamificationDataSource } from "./repositoryFactory";
import { createClient as createBrowserSupabaseClient } from "@/lib/supabase/client";

export interface ConversacaoCenarioProgresso {
  cenarioId: string;
  praticadoEm: string;
  papelId?: string;
  totalPraticas: number;
}

const LOCAL_KEY = "mtd_conversacao_progresso_v1";
const TIPO_ACAO = "conversacao_cenario_concluido";
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function loadLocal(alunoId: string): Record<string, ConversacaoCenarioProgresso> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(`${LOCAL_KEY}:${alunoId}`);
    return raw ? (JSON.parse(raw) as Record<string, ConversacaoCenarioProgresso>) : {};
  } catch {
    return {};
  }
}

function saveLocal(alunoId: string, data: Record<string, ConversacaoCenarioProgresso>) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(`${LOCAL_KEY}:${alunoId}`, JSON.stringify(data));
    window.dispatchEvent(new CustomEvent("mtd_storage_updated", { detail: { entity: "conversacao" } }));
  } catch {
    // Falha silenciosa em armazenamento local
  }
}

export const conversacaoProgressRepository = {
  async listarProgressoAluno(
    alunoId: string
  ): Promise<Record<string, ConversacaoCenarioProgresso>> {
    if (!alunoId) return {};

    if (getGamificationDataSource() === "supabase" && UUID_REGEX.test(alunoId)) {
      try {
        const supabase = createBrowserSupabaseClient();
        if (supabase) {
          const { data, error } = await supabase
            .from("eventos_pontos")
            .select("origem_id, created_at, metadata")
            .eq("aluno_id", alunoId)
            .eq("tipo_acao", TIPO_ACAO)
            .order("created_at", { ascending: false });

          if (!error && data) {
            const map: Record<string, ConversacaoCenarioProgresso> = {};
            for (const row of data as Array<{
              origem_id: string | null;
              created_at: string;
              metadata?: { papelId?: string } | null;
            }>) {
              const cid = row.origem_id;
              if (!cid) continue;
              if (!map[cid]) {
                map[cid] = {
                  cenarioId: cid,
                  praticadoEm: row.created_at,
                  papelId: row.metadata?.papelId,
                  totalPraticas: 1,
                };
              } else {
                map[cid].totalPraticas += 1;
              }
            }
            return map;
          }
        }
      } catch (err) {
        console.warn("[ConversacaoProgress] Fallback local:", err);
      }
    }

    return loadLocal(alunoId);
  },

  async marcarCenarioPraticado(params: {
    alunoId: string;
    cenarioId: string;
    cenarioTitulo: string;
    papelId?: string;
  }): Promise<ConversacaoCenarioProgresso> {
    const nowIso = new Date().toISOString();

    if (getGamificationDataSource() === "supabase" && UUID_REGEX.test(params.alunoId)) {
      const supabase = createBrowserSupabaseClient();
      if (supabase) {
        const { error } = await supabase.from("eventos_pontos").insert({
          id: `conv-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
          aluno_id: params.alunoId,
          tipo_acao: TIPO_ACAO,
          pontos: 0,
          origem_id: params.cenarioId,
          descricao: `Cenário de Conversação praticado: ${params.cenarioTitulo}`,
          metadata: {
            cenarioTitulo: params.cenarioTitulo,
            papelId: params.papelId || null,
            praticadoEm: nowIso,
          },
        });

        if (!error) {
          if (typeof window !== "undefined") {
            window.dispatchEvent(
              new CustomEvent("mtd_storage_updated", { detail: { entity: "conversacao" } })
            );
          }
          return {
            cenarioId: params.cenarioId,
            praticadoEm: nowIso,
            papelId: params.papelId,
            totalPraticas: 1,
          };
        }
        console.warn("[ConversacaoProgress] Erro ao gravar no Supabase:", error.message);
      }
    }

    const current = loadLocal(params.alunoId);
    const prev = current[params.cenarioId];
    const nextItem: ConversacaoCenarioProgresso = {
      cenarioId: params.cenarioId,
      praticadoEm: nowIso,
      papelId: params.papelId,
      totalPraticas: (prev?.totalPraticas || 0) + 1,
    };
    current[params.cenarioId] = nextItem;
    saveLocal(params.alunoId, current);
    return nextItem;
  },
};
