import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { getAlunoDashboardData, gamificacaoRepository } from "@/data/api";
import { getServerIdentity } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { obterProximaAulaAlunoServer } from "@/lib/aluno/serverProximaAula";
import { calcularPlanoDiario, ContextoPlanoDiario } from "@/data/planoDiarioMotor";
import { StudentDashboardGreeting } from "@/components/aluno/dashboard/StudentDashboardGreeting";
import { CompactNextClassCard } from "@/components/aluno/dashboard/CompactNextClassCard";
import { CompactAvaliacaoPendenteCard } from "@/components/aluno/dashboard/CompactAvaliacaoPendenteCard";
import {
  DashboardContextNotification,
  ContextNotificationData,
} from "@/components/aluno/dashboard/DashboardContextNotification";
import {
  StudentPrimaryCard,
  StudentQuickActions,
  StudentWeeklySummary,
  StudentSection,
} from "@/components/aluno/app";

export const dynamic = "force-dynamic";

export default async function AlunoDashboardPage() {
  const identity = await getServerIdentity("aluno");
  const targetAlunoId = identity?.isRealAuth
    ? identity.alunoId || ""
    : identity?.alunoId || "alu-001";

  const [data, conquistasAluno, proximaAulaServer] = await Promise.all([
    getAlunoDashboardData(targetAlunoId),
    gamificacaoRepository.listarConquistasAluno(targetAlunoId).catch(() => []),
    obterProximaAulaAlunoServer(identity, targetAlunoId),
  ]);

  const conquistaDestaque = conquistasAluno[0];

  // Carrega atividades interativas reais do aluno (Biblioteca de Prática E1)
  let atividadeRecomendada: {
    id: string;
    titulo: string;
    categoria: string;
    tempoEstimadoMinutos: number;
    emAndamento: boolean;
    tentativaAtivaId?: string;
    totalItens?: number;
  } | null = null;
  let totalPraticasPendentes = 0;

  try {
    const supabase = await createServerSupabaseClient();
    if (supabase) {
      const { data: ativs } = await supabase.rpc("listar_atividades_aluno");
      if (ativs && ativs.length > 0) {
        const typedAtivs = ativs as Array<{
          id: string;
          titulo: string;
          categoria?: string;
          status_aluno?: string;
          tempo_estimado_minutos?: number;
          tentativa_ativa_id?: string | null;
          total_questoes?: number;
        }>;
        const pendentes = typedAtivs.filter((a) => a.status_aluno !== "concluida");
        totalPraticasPendentes = pendentes.length;
        const recomendada =
          pendentes.find((a) => a.status_aluno === "em_andamento") ||
          pendentes[0] ||
          null;
        if (recomendada) {
          atividadeRecomendada = {
            id: recomendada.id,
            titulo: recomendada.titulo,
            categoria: recomendada.categoria || "Atividade",
            tempoEstimadoMinutos: recomendada.tempo_estimado_minutos || 15,
            emAndamento: recomendada.status_aluno === "em_andamento",
            tentativaAtivaId: recomendada.tentativa_ativa_id || undefined,
            totalItens: recomendada.total_questoes || undefined,
          };
        }
      }
    }
  } catch {
    // Segue com demais fontes reais caso RPC de atividades não esteja acessível
  }

  const selfPendente =
    data.selfPresentationAtiva &&
    (data.selfPresentationAtiva.status === "rascunho" ||
      data.selfPresentationAtiva.status === "reenvio_solicitado")
      ? {
          id: data.selfPresentationAtiva.id,
          titulo:
            data.selfPresentationAtiva.tipo === "reavaliacao"
              ? "Reavaliação Oral (Self Presentation)"
              : "Self Presentation (Nivelamento)",
          reenvioSolicitado:
            data.selfPresentationAtiva.status === "reenvio_solicitado",
          linkDestino: `/aluno/self-presentation/${data.selfPresentationAtiva.id}`,
        }
      : null;

  const contextoPlano: ContextoPlanoDiario = {
    alunoId: data.aluno.id,
    proximaAula: data.proximaAula
      ? {
          id: data.proximaAula.id,
          titulo: data.proximaAula.titulo,
          data: new Date().toISOString().split("T")[0],
          horario: data.proximaAula.horario,
          meetingUrl: data.proximaAula.meetingUrl,
          status: data.proximaAula.status,
        }
      : null,
    atividades: (data.atividadesPendentes || []).map((a) => ({
      id: a.id,
      titulo: a.titulo,
      concluida: a.concluida,
      prazoEntrega: a.duracaoTexto.includes("Prazo:")
        ? a.duracaoTexto.replace("Prazo: ", "").split("/").reverse().join("-")
        : null,
      atrasada: false,
    })),
    avaliacoesPendentes: data.progressoJornada?.proximaAvaliacaoPendente
      ? [
          {
            id: data.progressoJornada.proximaAvaliacaoPendente.id,
            titulo: data.progressoJornada.proximaAvaliacaoPendente.titulo,
            tipo: data.progressoJornada.proximaAvaliacaoPendente.tipo,
            prazo: data.progressoJornada.proximaAvaliacaoPendente.prazo,
          },
        ]
      : [],
    flashcards:
      data.flashcardsResumo && data.flashcardsResumo.totalParaRevisarHoje > 0
        ? {
            revisoesHoje: data.flashcardsResumo.totalParaRevisarHoje,
            sequenciaDias: data.flashcardsResumo.sequenciaDias,
          }
        : null,
    selfPresentationPendente: selfPendente,
    praticaDiaria: data.praticaDeHoje
      ? {
          id: data.praticaDeHoje.id,
          titulo: data.praticaDeHoje.titulo,
          duracaoMinutos: 15,
        }
      : null,
  };

  const acoesPlano = calcularPlanoDiario(contextoPlano);
  const acoesPrioritarias = acoesPlano.filter(
    (a) => a.tipo !== "feedback" && a.tipo !== "conquista"
  );

  // Define os dados reais exibidos no card principal "Plano de hoje"
  let planoCategoria = "ATIVIDADE";
  let planoTitulo: string | undefined;
  let planoMeta: string | undefined;
  let planoCta = "Continuar atividade";
  let planoHref = "/aluno/praticar";
  const planoProgresso =
    data.progressoJornada?.percentualConclusaoModulo ?? data.aluno.journeyProgress ?? 0;

  if (atividadeRecomendada) {
    planoCategoria = atividadeRecomendada.categoria.toUpperCase();
    planoTitulo = atividadeRecomendada.titulo;
    const partesMeta: string[] = [];
    if (totalPraticasPendentes > 0) {
      partesMeta.push(
        `${totalPraticasPendentes} ${totalPraticasPendentes === 1 ? "prática" : "práticas"}`
      );
    }
    partesMeta.push(`${atividadeRecomendada.tempoEstimadoMinutos} min`);
    planoMeta = partesMeta.join(" • ");
    planoCta = atividadeRecomendada.emAndamento
      ? "Continuar atividade"
      : "Iniciar atividade";
    planoHref = atividadeRecomendada.emAndamento
      ? `/aluno/atividades/${atividadeRecomendada.id}/realizar`
      : `/aluno/atividades/${atividadeRecomendada.id}`;
  } else if (acoesPrioritarias[0]) {
    const primeira = acoesPrioritarias[0];
    planoCategoria =
      primeira.tipo === "flashcards"
        ? "FLASHCARDS"
        : primeira.tipo === "aula_proxima"
          ? "AULA DE HOJE"
          : "PRÁTICA DIÁRIA";
    planoTitulo = primeira.titulo;
    planoMeta = primeira.prazoOuTempo || primeira.contexto;
    planoCta = primeira.botaoTexto || "Começar agora";
    planoHref = primeira.href;
  }

  let contextoNotificacao: ContextNotificationData | null = null;
  if (data.selfPresentationAtiva && data.selfPresentationAtiva.status === "avaliada") {
    contextoNotificacao = {
      tipo: "parecer",
      titulo: "Seu parecer de nivelamento está disponível",
      linkDestino: `/aluno/self-presentation/${data.selfPresentationAtiva.id}`,
      ctaTexto: "Ver parecer",
    };
  } else if (conquistaDestaque) {
    contextoNotificacao = {
      tipo: "conquista",
      titulo: `Conquista desbloqueada: ${conquistaDestaque.modeloNome}`,
      linkDestino: "/aluno/conquistas",
      ctaTexto: "Ver",
    };
  }

  const acoesSecundarias = acoesPrioritarias.slice(0, 4);

  return (
    <div className="space-y-6 sm:space-y-7">
      {/* 1–3. Saudação única + contexto curto + sequência e progresso */}
      <StudentDashboardGreeting
        nomeAluno={identity?.nomeCompleto || data.aluno.name}
        totalAcoesHoje={totalPraticasPendentes + acoesPrioritarias.length}
        sequenciaDias={data.flashcardsResumo?.sequenciaDias || 0}
        percentualJornada={
          data.progressoJornada?.percentualConclusaoModulo ??
          data.aluno.journeyProgress ??
          0
        }
      />

      {/* Aviso contextual discreto (se houver conquista recente) */}
      <DashboardContextNotification notificacao={contextoNotificacao} />

      {/* Avaliação pós-aula pendente (exibida apenas quando existir pendência real) */}
      <CompactAvaliacaoPendenteCard alunoId={targetAlunoId} />

      {/* 4. Card principal "Plano de hoje" */}
      <StudentPrimaryCard
        categoria={planoCategoria}
        titulo={planoTitulo}
        metaTexto={planoMeta}
        progressoPercentual={planoProgresso}
        ctaTexto={planoCta}
        ctaHref={planoHref}
        totalAcoesRestantes={totalPraticasPendentes || acoesPrioritarias.length}
      />

      {/* 5. Painel integrado "Prática rápida" */}
      <StudentQuickActions
        totalAtividadesPendentes={totalPraticasPendentes}
        revisoesFlashcards={data.flashcardsResumo?.totalParaRevisarHoje || 0}
      />

      {/* 6. Próxima aula em barra horizontal compacta */}
      <CompactNextClassCard aula={proximaAulaServer ?? data.proximaAula} />

      {/* 7. Resumo semanal compacto */}
      <StudentWeeklySummary
        tempoEstudoTexto={data.aluno.studyHoursThisWeek}
        atividadesConcluidasCount={data.aluno.completedActivitiesCount}
        dias={data.evolucaoSemanal || []}
      />

      {/* 8. Conteúdo secundário (somente quando houver outras pendências úteis) */}
      {acoesSecundarias.length > 1 && (
        <StudentSection
          title="Na fila de hoje"
          actionLabel="Ver tudo"
          actionHref="/aluno/praticar"
        >
          <div className="flex overflow-x-auto snap-x snap-mandatory gap-3 -mx-5 px-5 pb-2 sm:mx-0 sm:px-0 sm:grid sm:grid-cols-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {acoesSecundarias.map((acao) => (
              <Link
                key={`${acao.tipo}-${acao.id}`}
                href={acao.href}
                className="snap-start shrink-0 min-w-[230px] sm:min-w-0 student-surface-card p-4 flex flex-col justify-between gap-3 hover:border-[#6038E8]/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6038E8]"
              >
                <div className="space-y-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#667085]">
                    {acao.prazoOuTempo || "Prioridade"}
                  </p>
                  <h3 className="text-[15px] font-bold text-[#07162F] line-clamp-2">
                    {acao.titulo}
                  </h3>
                </div>
                <span className="inline-flex items-center gap-1 text-xs font-bold text-[#6038E8]">
                  <span>{acao.botaoTexto || "Abrir"}</span>
                  <ArrowRight className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                </span>
              </Link>
            ))}
          </div>
        </StudentSection>
      )}
    </div>
  );
}
