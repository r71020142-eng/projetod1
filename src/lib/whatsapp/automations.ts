import "server-only";
import crypto from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { enfileirarMensagemWhatsapp } from "./outbox";
import { normalizePhoneE164 } from "./phone";
import {
  formatDateSaoPaulo,
  formatTimeSaoPaulo,
  getCompletedCourseMonthsIfMilestoneToday,
  getSaoPauloDateParts,
  isBirthdayTodaySaoPaulo,
  renderTemplate,
} from "./templates";
import { validateZoomUrl } from "./zoom";

type ConfigMap = Record<
  string,
  {
    ativo: boolean;
    antecedenciaMinutos: number;
    horarioEnvioLocal: string | null;
    templateMensagem: string;
  }
>;

async function carregarConfigAutomacoes(
  supabase: SupabaseClient,
  overrideGlobalActive?: boolean
): Promise<{
  integracaoAtiva: boolean;
  configs: ConfigMap;
}> {
  const [{ data: globalCfg }, { data: rows }] = await Promise.all([
    supabase
      .from("whatsapp_configuracoes_globais")
      .select("integracao_ativa")
      .eq("id", 1)
      .maybeSingle(),
    supabase.from("whatsapp_automacoes_config").select("*"),
  ]);

  const configs: ConfigMap = {};
  for (const r of rows || []) {
    configs[r.categoria] = {
      ativo: Boolean(r.ativo),
      antecedenciaMinutos: Number(r.antecedencia_minutos || 0),
      horarioEnvioLocal: r.horario_envio_local || null,
      templateMensagem: r.template_mensagem || "",
    };
  }

  return {
    integracaoAtiva:
      overrideGlobalActive !== undefined
        ? overrideGlobalActive
        : Boolean(globalCfg?.integracao_ativa),
    configs,
  };
}

function getAppBaseUrl(): string {
  return (
    process.env.WHATSAPP_WEBHOOK_BASE_URL?.trim() ||
    process.env.NEXT_PUBLIC_APP_URL?.trim() ||
    "https://demonstrativo-mtd.vercel.app"
  ).replace(/\/+$/, "");
}

/**
 * 6.1 e 6.2 — Lembretes de aulas programadas (professor sem link Zoom + alunos matriculados).
 */
export async function enfileirarLembretesAulasProgramadas(
  supabase: SupabaseClient,
  options: { now?: Date; windowMarginMinutes?: number; onlyAulaIds?: string[]; overrideGlobalActive?: boolean } = {}
): Promise<{
  professorLembretes: number;
  alunoLembretes: number;
}> {
  const { now = new Date(), windowMarginMinutes = 10, onlyAulaIds, overrideGlobalActive } = options;
  const { integracaoAtiva, configs } = await carregarConfigAutomacoes(supabase, overrideGlobalActive);
  if (!integracaoAtiva) return { professorLembretes: 0, alunoLembretes: 0 };

  const cfgProf = configs.lembrete_professor_zoom;
  const cfgAluno = configs.lembrete_aluno_aula;

  const maxAntecedencia = Math.max(
    cfgProf?.ativo ? cfgProf.antecedenciaMinutos : 0,
    cfgAluno?.ativo ? cfgAluno.antecedenciaMinutos : 0
  );

  if (maxAntecedencia === 0 && !cfgProf?.ativo && !cfgAluno?.ativo) {
    return { professorLembretes: 0, alunoLembretes: 0 };
  }

  const horizonEnd = new Date(
    now.getTime() + (maxAntecedencia + windowMarginMinutes) * 60_000
  ).toISOString();

  let aulasQuery = supabase
    .from("aulas")
    .select(
      "id, turma_id, professor_id, titulo, inicio_em, fim_em, status, meeting_url, codigo_whatsapp, turmas(id, nome), professores(id, nome_completo, telefone, status, whatsapp_opt_out)"
    )
    .eq("status", "agendada")
    .gt("inicio_em", now.toISOString())
    .lte("inicio_em", horizonEnd);

  if (onlyAulaIds && onlyAulaIds.length > 0) {
    aulasQuery = aulasQuery.in("id", onlyAulaIds);
  }

  const { data: aulas } = await aulasQuery;

  let professorLembretes = 0;
  let alunoLembretes = 0;

  for (const aula of aulas || []) {
    const startMs = new Date(aula.inicio_em).getTime();
    const minutesUntilStart = (startMs - now.getTime()) / 60_000;
    const turmaObj = Array.isArray(aula.turmas) ? aula.turmas[0] : aula.turmas;
    const profObj = Array.isArray(aula.professores)
      ? aula.professores[0]
      : aula.professores;

    const turmaNome = turmaObj?.nome || "Turma Juno Academy";
    const profNome = profObj?.nome_completo || "Professor";
    const dataFmt = formatDateSaoPaulo(aula.inicio_em);
    const horarioFmt = formatTimeSaoPaulo(aula.inicio_em);
    const temLinkValido = Boolean(validateZoomUrl(aula.meeting_url));

    // 6.1. Lembrete ao professor quando faltam <= antecedência configurada (padrão 30 min) e sem Zoom válido
    if (
      cfgProf?.ativo &&
      !temLinkValido &&
      minutesUntilStart <= cfgProf.antecedenciaMinutos + windowMarginMinutes &&
      profObj?.status === "ativo" &&
      !profObj.whatsapp_opt_out
    ) {
      const profPhone = normalizePhoneE164(profObj.telefone);
      const codigoAula = aula.codigo_whatsapp || aula.id.slice(0, 6).toUpperCase();
      if (profPhone) {
        const msg = renderTemplate(cfgProf.templateMensagem, {
          professor_nome: profNome,
          aula_titulo: aula.titulo,
          turma_nome: turmaNome,
          data: dataFmt,
          horario: horarioFmt,
          codigo_aula: codigoAula,
        });
        const res = await enfileirarMensagemWhatsapp(supabase, {
          idempotencyKey: `prof_zoom:${aula.id}:${aula.inicio_em}`,
          categoria: "lembrete_professor_zoom",
          destinatarioTipo: "professor",
          destinatarioId: profObj.id,
          destinatarioNome: profNome,
          telefoneE164: profPhone,
          entidadeOrigem: "aulas",
          entidadeOrigemId: aula.id,
          mensagem: msg,
          metadadosSeguros: { codigo_aula: codigoAula },
        });
        if (res.enqueued) professorLembretes++;
      }
    }

    // 6.2. Lembrete aos alunos matriculados e consentidos
    if (
      cfgAluno?.ativo &&
      minutesUntilStart <= cfgAluno.antecedenciaMinutos + windowMarginMinutes
    ) {
      const { data: matriculas } = await supabase
        .from("matriculas_turmas")
        .select(
          "id, aluno_id, alunos(id, nome_completo, telefone, status, aceitou_whatsapp, whatsapp_opt_out)"
        )
        .eq("turma_id", aula.turma_id)
        .eq("status", "ativa");

      const blocoZoom = temLinkValido
        ? `Link da sala Zoom: ${aula.meeting_url}`
        : "O link da sala Zoom será enviado assim que for disponibilizado pelo professor.";

      for (const mat of matriculas || []) {
        const alu = Array.isArray(mat.alunos) ? mat.alunos[0] : mat.alunos;
        if (!alu || alu.status !== "ativo") continue;
        if (!alu.aceitou_whatsapp || alu.whatsapp_opt_out) continue;

        const aluPhone = normalizePhoneE164(alu.telefone);
        if (!aluPhone) continue;

        const msg = renderTemplate(cfgAluno.templateMensagem, {
          aluno_nome: alu.nome_completo.split(" ")[0],
          aula_titulo: aula.titulo,
          turma_nome: turmaNome,
          professor_nome: profNome,
          data: dataFmt,
          horario: horarioFmt,
          bloco_zoom: blocoZoom,
        });

        const res = await enfileirarMensagemWhatsapp(supabase, {
          idempotencyKey: `aluno_aula:${aula.id}:${alu.id}:${aula.inicio_em}`,
          categoria: "lembrete_aluno_aula",
          destinatarioTipo: "aluno",
          destinatarioId: alu.id,
          destinatarioNome: alu.nome_completo,
          telefoneE164: aluPhone,
          entidadeOrigem: "aulas",
          entidadeOrigemId: aula.id,
          mensagem: msg,
          metadadosSeguros: { tem_zoom: temLinkValido },
        });
        if (res.enqueued) alunoLembretes++;
      }
    }
  }

  return { professorLembretes, alunoLembretes };
}

/**
 * 6.2 complemento — Envia o link recém-cadastrado pelo professor/webhook aos alunos elegíveis da turma.
 */
export async function enfileirarAtualizacaoZoomAlunos(
  supabase: SupabaseClient,
  params: { aulaId: string; meetingUrl: string; overrideGlobalActive?: boolean }
): Promise<number> {
  const validZoom = validateZoomUrl(params.meetingUrl);
  if (!validZoom) return 0;

  const { integracaoAtiva, configs } = await carregarConfigAutomacoes(supabase, params.overrideGlobalActive);
  if (!integracaoAtiva || !configs.lembrete_aluno_aula?.ativo) return 0;

  const { data: aula } = await supabase
    .from("aulas")
    .select("id, turma_id, titulo, inicio_em, status, turmas(nome), professores(nome_completo)")
    .eq("id", params.aulaId)
    .maybeSingle();

  if (!aula || aula.status !== "agendada") return 0;

  const turmaObj = Array.isArray(aula.turmas) ? aula.turmas[0] : aula.turmas;
  const profObj = Array.isArray(aula.professores) ? aula.professores[0] : aula.professores;

  const { data: matriculas } = await supabase
    .from("matriculas_turmas")
    .select("aluno_id, alunos(id, nome_completo, telefone, status, aceitou_whatsapp, whatsapp_opt_out)")
    .eq("turma_id", aula.turma_id)
    .eq("status", "ativa");

  const urlHash = crypto.createHash("sha256").update(validZoom).digest("hex").slice(0, 12);
  let total = 0;

  for (const mat of matriculas || []) {
    const alu = Array.isArray(mat.alunos) ? mat.alunos[0] : mat.alunos;
    if (!alu || alu.status !== "ativo" || !alu.aceitou_whatsapp || alu.whatsapp_opt_out) {
      continue;
    }
    const phone = normalizePhoneE164(alu.telefone);
    if (!phone) continue;

    const msg = `Olá, ${alu.nome_completo.split(" ")[0]}! O link do Zoom da sua aula "${aula.titulo}" (${turmaObj?.nome || "Turma"} • ${formatDateSaoPaulo(aula.inicio_em)} às ${formatTimeSaoPaulo(aula.inicio_em)}) com Prof. ${profObj?.nome_completo || "Docente"} foi liberado: ${validZoom} Para parar de receber avisos, responda PARAR.`;

    const res = await enfileirarMensagemWhatsapp(supabase, {
      idempotencyKey: `aluno_zoom_update:${aula.id}:${alu.id}:${urlHash}`,
      categoria: "lembrete_aluno_aula",
      destinatarioTipo: "aluno",
      destinatarioId: alu.id,
      destinatarioNome: alu.nome_completo,
      telefoneE164: phone,
      entidadeOrigem: "aulas",
      entidadeOrigemId: aula.id,
      mensagem: msg,
    });
    if (res.enqueued) total++;
  }

  return total;
}

/**
 * 6.3 — Aviso ao professor sobre nova aula ou alteração relevante.
 */
export async function enfileirarAvisoProfessorAula(
  supabase: SupabaseClient,
  params: { aulaId: string; tipoEvento: "criada" | "alterada"; overrideGlobalActive?: boolean }
): Promise<number> {
  const { integracaoAtiva, configs } = await carregarConfigAutomacoes(supabase, params.overrideGlobalActive);
  const cfg = configs.aviso_professor_nova_aula;
  if (!integracaoAtiva || !cfg?.ativo) return 0;

  const { data: aula } = await supabase
    .from("aulas")
    .select(
      "id, titulo, inicio_em, status, professores(id, nome_completo, telefone, status, whatsapp_opt_out), turmas(nome)"
    )
    .eq("id", params.aulaId)
    .maybeSingle();

  if (!aula || aula.status === "cancelada" || aula.status === "concluida") return 0;

  const prof = Array.isArray(aula.professores) ? aula.professores[0] : aula.professores;
  const turma = Array.isArray(aula.turmas) ? aula.turmas[0] : aula.turmas;
  if (!prof || prof.status !== "ativo" || prof.whatsapp_opt_out) return 0;

  const phone = normalizePhoneE164(prof.telefone);
  if (!phone) return 0;

  const msg = renderTemplate(cfg.templateMensagem, {
    professor_nome: prof.nome_completo,
    acao_aula: params.tipoEvento === "criada" ? "Nova aula agendada" : "Aula atualizada",
    aula_titulo: aula.titulo,
    turma_nome: turma?.nome || "Turma Juno Academy",
    data: formatDateSaoPaulo(aula.inicio_em),
    horario: formatTimeSaoPaulo(aula.inicio_em),
    link_portal: `${getAppBaseUrl()}/professor/agenda`,
  });

  const res = await enfileirarMensagemWhatsapp(supabase, {
    idempotencyKey: `prof_nova_aula:${aula.id}:${params.tipoEvento}:${aula.inicio_em}`,
    categoria: "aviso_professor_nova_aula",
    destinatarioTipo: "professor",
    destinatarioId: prof.id,
    destinatarioNome: prof.nome_completo,
    telefoneE164: phone,
    entidadeOrigem: "aulas",
    entidadeOrigemId: aula.id,
    mensagem: msg,
  });

  return res.enqueued ? 1 : 0;
}

/**
 * 6.3b — Aviso imediato aos alunos matriculados e consentidos quando uma nova aula é agendada ou alterada.
 */
export async function enfileirarAvisoAlunosAula(
  supabase: SupabaseClient,
  params: { aulaId: string; tipoEvento: "criada" | "alterada"; overrideGlobalActive?: boolean }
): Promise<number> {
  const { integracaoAtiva, configs } = await carregarConfigAutomacoes(supabase, params.overrideGlobalActive);
  const cfg = configs.aviso_aluno_nova_aula;
  if (!integracaoAtiva || !cfg?.ativo) return 0;

  const { data: aula } = await supabase
    .from("aulas")
    .select(
      "id, turma_id, titulo, inicio_em, status, meeting_url, turmas(nome), professores(nome_completo)"
    )
    .eq("id", params.aulaId)
    .maybeSingle();

  if (!aula || aula.status === "cancelada" || aula.status === "concluida") return 0;
  if (new Date(aula.inicio_em).getTime() <= Date.now() - 10 * 60_000) return 0;

  const turmaObj = Array.isArray(aula.turmas) ? aula.turmas[0] : aula.turmas;
  const profObj = Array.isArray(aula.professores) ? aula.professores[0] : aula.professores;

  const { data: matriculas } = await supabase
    .from("matriculas_turmas")
    .select("aluno_id, alunos(id, nome_completo, telefone, status, aceitou_whatsapp, whatsapp_opt_out)")
    .eq("turma_id", aula.turma_id)
    .eq("status", "ativa");

  const validZoom = validateZoomUrl(aula.meeting_url);
  const blocoZoom = validZoom
    ? `Link da sala Zoom: ${validZoom}`
    : "O link da sala Zoom será enviado assim que for disponibilizado pelo professor.";
  const acaoAula = params.tipoEvento === "criada" ? "Nova aula agendada" : "Aula reagendada";
  const turmaNome = turmaObj?.nome || "Turma Juno Academy";
  const profNome = profObj?.nome_completo || "Professor";
  const dataFmt = formatDateSaoPaulo(aula.inicio_em);
  const horarioFmt = formatTimeSaoPaulo(aula.inicio_em);

  let total = 0;
  for (const mat of matriculas || []) {
    const alu = Array.isArray(mat.alunos) ? mat.alunos[0] : mat.alunos;
    if (!alu || alu.status !== "ativo" || !alu.aceitou_whatsapp || alu.whatsapp_opt_out) {
      continue;
    }

    const phone = normalizePhoneE164(alu.telefone);
    if (!phone) continue;

    const msg = renderTemplate(cfg.templateMensagem, {
      aluno_nome: alu.nome_completo.split(" ")[0],
      acao_aula: acaoAula,
      aula_titulo: aula.titulo,
      turma_nome: turmaNome,
      professor_nome: profNome,
      data: dataFmt,
      horario: horarioFmt,
      bloco_zoom: blocoZoom,
    });

    const res = await enfileirarMensagemWhatsapp(supabase, {
      idempotencyKey: `aluno_nova_aula:${aula.id}:${alu.id}:${params.tipoEvento}:${aula.inicio_em}`,
      categoria: "aviso_aluno_nova_aula",
      destinatarioTipo: "aluno",
      destinatarioId: alu.id,
      destinatarioNome: alu.nome_completo,
      telefoneE164: phone,
      entidadeOrigem: "aulas",
      entidadeOrigemId: aula.id,
      mensagem: msg,
      metadadosSeguros: { tem_zoom: Boolean(validZoom) },
    });
    if (res.enqueued) total++;
  }

  return total;
}

/**
 * 6.4 — Aviso de novo material publicado exclusivamente para destinatários autorizados e consentidos.
 * Nunca cria URL pública permanente para arquivo privado: envia link autenticado do portal discente.
 */
export async function enfileirarAvisoNovoMaterial(
  supabase: SupabaseClient,
  params: { materialId: string; overrideGlobalActive?: boolean }
): Promise<number> {
  const { integracaoAtiva, configs } = await carregarConfigAutomacoes(supabase, params.overrideGlobalActive);
  const cfg = configs.aviso_novo_material;
  if (!integracaoAtiva || !cfg?.ativo) return 0;

  const { data: mat } = await supabase
    .from("materiais")
    .select("id, titulo, status, destino_tipo, destino_id")
    .eq("id", params.materialId)
    .maybeSingle();

  if (!mat || mat.status !== "publicado") return 0;

  interface AlunoElegivelRow {
    id: string;
    nome_completo: string;
    telefone: string | null;
    status: string;
    aceitou_whatsapp: boolean;
    whatsapp_opt_out: boolean;
  }

  let destinatarios: AlunoElegivelRow[] = [];

  if (mat.destino_tipo === "aluno" && mat.destino_id) {
    const { data } = await supabase
      .from("alunos")
      .select("id, nome_completo, telefone, status, aceitou_whatsapp, whatsapp_opt_out")
      .eq("id", mat.destino_id);
    destinatarios = (data || []) as AlunoElegivelRow[];
  } else if (mat.destino_tipo === "turma" && mat.destino_id) {
    const { data: mats } = await supabase
      .from("matriculas_turmas")
      .select("alunos(id, nome_completo, telefone, status, aceitou_whatsapp, whatsapp_opt_out)")
      .eq("turma_id", mat.destino_id)
      .eq("status", "ativa");
    for (const row of mats || []) {
      const a = Array.isArray(row.alunos) ? row.alunos[0] : row.alunos;
      if (a) destinatarios.push(a as AlunoElegivelRow);
    }
  } else if (mat.destino_tipo === "geral") {
    const { data } = await supabase
      .from("alunos")
      .select("id, nome_completo, telefone, status, aceitou_whatsapp, whatsapp_opt_out")
      .eq("status", "ativo")
      .eq("aceitou_whatsapp", true)
      .eq("whatsapp_opt_out", false);
    destinatarios = (data || []) as AlunoElegivelRow[];
  }

  let total = 0;
  const linkPortal = `${getAppBaseUrl()}/aluno/materiais/${mat.id}`;

  for (const alu of destinatarios) {
    if (alu.status !== "ativo" || !alu.aceitou_whatsapp || alu.whatsapp_opt_out) {
      continue;
    }
    const phone = normalizePhoneE164(alu.telefone);
    if (!phone) continue;

    const msg = renderTemplate(cfg.templateMensagem, {
      aluno_nome: alu.nome_completo.split(" ")[0],
      material_titulo: mat.titulo,
      link_portal: linkPortal,
    });

    const res = await enfileirarMensagemWhatsapp(supabase, {
      idempotencyKey: `novo_material:${mat.id}:${alu.id}`,
      categoria: "aviso_novo_material",
      destinatarioTipo: "aluno",
      destinatarioId: alu.id,
      destinatarioNome: alu.nome_completo,
      telefoneE164: phone,
      entidadeOrigem: "materiais",
      entidadeOrigemId: mat.id,
      mensagem: msg,
    });
    if (res.enqueued) total++;
  }

  return total;
}

/**
 * Reconcilia aulas futuras recém-criadas (próximas 48h) e materiais recém-publicados
 * como rede de segurança no cron para fluxos disparados fora de rotas customizadas.
 */
export async function reconciliarNovasAulasEMateriais(
  supabase: SupabaseClient,
  now: Date = new Date()
): Promise<{ novasAulasAvisos: number; novosMateriaisAvisos: number }> {
  const windowStart = new Date(now.getTime() - 24 * 3600_000).toISOString();
  const [{ data: aulasRecentes }, { data: matsRecentes }] = await Promise.all([
    supabase
      .from("aulas")
      .select("id")
      .eq("status", "agendada")
      .gt("inicio_em", now.toISOString())
      .gte("created_at", windowStart)
      .limit(30),
    supabase
      .from("materiais")
      .select("id")
      .eq("status", "publicado")
      .gte("updated_at", windowStart)
      .limit(20),
  ]);

  let novasAulasAvisos = 0;
  for (const a of aulasRecentes || []) {
    novasAulasAvisos += await enfileirarAvisoProfessorAula(supabase, {
      aulaId: a.id,
      tipoEvento: "criada",
    });
    novasAulasAvisos += await enfileirarAvisoAlunosAula(supabase, {
      aulaId: a.id,
      tipoEvento: "criada",
    });
  }

  let novosMateriaisAvisos = 0;
  for (const m of matsRecentes || []) {
    novosMateriaisAvisos += await enfileirarAvisoNovoMaterial(supabase, {
      materialId: m.id,
    });
  }

  return { novasAulasAvisos, novosMateriaisAvisos };
}

/**
 * 6.5 e 6.6 — Aniversários de alunos e marcos mensais de curso em America/Sao_Paulo.
 */
export async function enfileirarAniversariosEMarcos(
  supabase: SupabaseClient,
  options: { now?: Date; overrideGlobalActive?: boolean } = {}
): Promise<{ aniversarios: number; marcosMensais: number }> {
  const { now = new Date(), overrideGlobalActive } = options;
  const { integracaoAtiva, configs } = await carregarConfigAutomacoes(supabase, overrideGlobalActive);
  if (!integracaoAtiva) return { aniversarios: 0, marcosMensais: 0 };

  const todaySP = getSaoPauloDateParts(now);
  let aniversarios = 0;
  let marcosMensais = 0;

  // 6.5 Aniversários
  const cfgNiver = configs.aniversario_aluno;
  if (cfgNiver?.ativo) {
    const targetHHMM = cfgNiver.horarioEnvioLocal || "09:00";
    if (todaySP.hhmm >= targetHHMM) {
      const { data: alunos } = await supabase
        .from("alunos")
        .select("id, nome_completo, telefone, data_nascimento, status, aceitou_whatsapp, whatsapp_opt_out")
        .eq("status", "ativo")
        .eq("aceitou_whatsapp", true)
        .eq("whatsapp_opt_out", false)
        .not("data_nascimento", "is", null);

      for (const alu of alunos || []) {
        if (!isBirthdayTodaySaoPaulo(alu.data_nascimento, now)) continue;
        const phone = normalizePhoneE164(alu.telefone);
        if (!phone) continue;

        const msg = renderTemplate(cfgNiver.templateMensagem, {
          aluno_nome: alu.nome_completo.split(" ")[0],
        });

        const res = await enfileirarMensagemWhatsapp(supabase, {
          idempotencyKey: `aniversario:${alu.id}:${todaySP.year}`,
          categoria: "aniversario_aluno",
          destinatarioTipo: "aluno",
          destinatarioId: alu.id,
          destinatarioNome: alu.nome_completo,
          telefoneE164: phone,
          entidadeOrigem: "alunos",
          entidadeOrigemId: alu.id,
          mensagem: msg,
        });
        if (res.enqueued) aniversarios++;
      }
    }
  }

  // 6.6 Marcos mensais
  const cfgMarco = configs.marco_mensal_aluno;
  if (cfgMarco?.ativo) {
    const targetHHMM = cfgMarco.horarioEnvioLocal || "10:00";
    if (todaySP.hhmm >= targetHHMM) {
      const { data: matriculas } = await supabase
        .from("matriculas_turmas")
        .select(
          "id, matriculado_em, turmas(nome), alunos(id, nome_completo, telefone, status, aceitou_whatsapp, whatsapp_opt_out)"
        )
        .eq("status", "ativa");

      for (const mat of matriculas || []) {
        const alu = Array.isArray(mat.alunos) ? mat.alunos[0] : mat.alunos;
        const turma = Array.isArray(mat.turmas) ? mat.turmas[0] : mat.turmas;
        if (!alu || alu.status !== "ativo" || !alu.aceitou_whatsapp || alu.whatsapp_opt_out) {
          continue;
        }

        const meses = getCompletedCourseMonthsIfMilestoneToday(mat.matriculado_em, now);
        if (!meses) continue;

        const phone = normalizePhoneE164(alu.telefone);
        if (!phone) continue;

        const msg = renderTemplate(cfgMarco.templateMensagem, {
          aluno_nome: alu.nome_completo.split(" ")[0],
          meses_curso: meses,
          turma_nome: turma?.nome || "Juno Academy",
        });

        const res = await enfileirarMensagemWhatsapp(supabase, {
          idempotencyKey: `marco_mensal:${mat.id}:m${meses}`,
          categoria: "marco_mensal_aluno",
          destinatarioTipo: "aluno",
          destinatarioId: alu.id,
          destinatarioNome: alu.nome_completo,
          telefoneE164: phone,
          entidadeOrigem: "matriculas_turmas",
          entidadeOrigemId: mat.id,
          mensagem: msg,
        });
        if (res.enqueued) marcosMensais++;
      }
    }
  }

  return { aniversarios, marcosMensais };
}
