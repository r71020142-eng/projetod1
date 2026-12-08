import "server-only";
import { ProximaAula } from "@/types";
import { UserIdentity } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { DEFAULT_TIMEZONE, utcToLocal } from "@/lib/dateUtils";

interface ServerAulaRow {
  id: string;
  turma_id: string | null;
  professor_id: string | null;
  inicio_em: string;
  fim_em: string | null;
  titulo: string;
  meeting_url: string | null;
  status: string;
}

interface ServerProfessorRow {
  id: string;
  nome_completo: string;
  avatar_url: string | null;
}

function formatDataTextoProximaAula(dateStr: string, timeStr: string): string {
  const { date: hojeStr } = utcToLocal(new Date().toISOString(), DEFAULT_TIMEZONE);
  const amanhaIso = new Date(Date.now() + 86_400_000).toISOString();
  const { date: amanhaStr } = utcToLocal(amanhaIso, DEFAULT_TIMEZONE);

  if (dateStr === hojeStr) {
    return `Hoje às ${timeStr}`;
  }
  if (dateStr === amanhaStr) {
    return `Amanhã às ${timeStr}`;
  }
  const [, mes, dia] = dateStr.split("-");
  return `${dia}/${mes} às ${timeStr}`;
}

function mapRowToProximaAula(
  aula: ServerAulaRow,
  professor: ServerProfessorRow | null,
  turmaNome: string | null
): ProximaAula {
  const { date, time } = utcToLocal(aula.inicio_em, DEFAULT_TIMEZONE);
  return {
    id: aula.id,
    modulo: turmaNome || "Turma regular",
    titulo: aula.titulo,
    dataTexto: formatDataTextoProximaAula(date, time),
    horario: time,
    inicioEm: aula.inicio_em,
    fimEm: aula.fim_em || undefined,
    professorNome: professor ? professor.nome_completo : "Docente da turma",
    professorTitulo: "Docente",
    professorAvatar: professor?.avatar_url || "/teacher-hd.jpg",
    status: "confirmada",
    meetingUrlNotice: aula.meeting_url
      ? "Link oficial da sala no Zoom verificado pela coordenação."
      : "Link da sala de aula será disponibilizado em breve pelo professor.",
    meetingUrl: aula.meeting_url || "",
  };
}

/**
 * Resolve a próxima aula do aluno diretamente via cliente autenticado SSR (cookies),
 * evitando que Server Components dependam de browser repositories sem sessão.
 */
export async function obterProximaAulaAlunoServer(
  identity: UserIdentity | null,
  targetAlunoId: string
): Promise<ProximaAula | null> {
  if (!identity?.isRealAuth || !targetAlunoId) {
    return null;
  }

  const nowMs = Date.now();

  try {
    if (identity.role === "aluno") {
      const supabase = createServerSupabaseClient();
      if (!supabase) return null;

      const [{ data: aulasData, error: aulasErr }, { data: profsData }] = await Promise.all([
        supabase.rpc("obter_minhas_aulas_aluno"),
        supabase.rpc("listar_professores_vinculados_aluno"),
      ]);

      if (aulasErr || !aulasData) return null;

      const aulas = (aulasData as ServerAulaRow[]).filter((a) => {
        if (a.status !== "agendada") return false;
        const limitIso = a.fim_em || a.inicio_em;
        return new Date(limitIso).getTime() >= nowMs;
      });
      if (aulas.length === 0) return null;

      aulas.sort((a, b) => new Date(a.inicio_em).getTime() - new Date(b.inicio_em).getTime());
      const proxima = aulas[0];

      const profs = (profsData || []) as ServerProfessorRow[];
      const prof = proxima.professor_id
        ? profs.find((p) => p.id === proxima.professor_id) || null
        : null;

      let turmaNome: string | null = null;
      if (proxima.turma_id) {
        const { data: tRow } = await supabase
          .from("turmas")
          .select("nome")
          .eq("id", proxima.turma_id)
          .maybeSingle();
        turmaNome = (tRow as { nome?: string } | null)?.nome || null;
      }

      return mapRowToProximaAula(proxima, prof, turmaNome);
    }

    if (identity.isMaster) {
      const admin = createAdminClient();
      if (!admin) return null;

      const { data: mats } = await admin
        .from("matriculas_turmas")
        .select("turma_id")
        .eq("aluno_id", targetAlunoId)
        .neq("status", "cancelada");

      const turmaIds = ((mats || []) as Array<{ turma_id: string }>).map((m) => m.turma_id);
      if (turmaIds.length === 0) return null;

      const { data: aulasData } = await admin
        .from("aulas")
        .select("id, turma_id, professor_id, inicio_em, fim_em, titulo, meeting_url, status")
        .in("turma_id", turmaIds)
        .eq("status", "agendada")
        .gte("fim_em", new Date(nowMs).toISOString())
        .order("inicio_em", { ascending: true })
        .limit(1);

      const proxima = ((aulasData || []) as ServerAulaRow[])[0];
      if (!proxima) return null;

      const [profRes, turmaRes] = await Promise.all([
        proxima.professor_id
          ? admin
              .from("professores")
              .select("id, nome_completo, avatar_url")
              .eq("id", proxima.professor_id)
              .maybeSingle()
          : Promise.resolve({ data: null }),
        proxima.turma_id
          ? admin.from("turmas").select("nome").eq("id", proxima.turma_id).maybeSingle()
          : Promise.resolve({ data: null }),
      ]);

      return mapRowToProximaAula(
        proxima,
        (profRes.data as ServerProfessorRow | null) || null,
        (turmaRes.data as { nome?: string } | null)?.nome || null
      );
    }
  } catch (err) {
    console.warn("[obterProximaAulaAlunoServer] Falha ao carregar próxima aula SSR:", err);
  }

  return null;
}
