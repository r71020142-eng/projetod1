import React from "react";
import { getAlunoDashboardData, gamificacaoRepository } from "@/data/api";
import { StudentDashboardGreeting } from "@/components/aluno/dashboard/StudentDashboardGreeting";
import { CompactNextClassCard } from "@/components/aluno/dashboard/CompactNextClassCard";
import { TodayPlanCard } from "@/components/aluno/dashboard/TodayPlanCard";
import { MobileNextActionCard } from "@/components/aluno/dashboard/MobileNextActionCard";
import { CompactProgressCard } from "@/components/aluno/dashboard/CompactProgressCard";
import { CompactAvaliacaoPendenteCard } from "@/components/aluno/dashboard/CompactAvaliacaoPendenteCard";
import { CompactPraticaRecomendadaCard } from "@/components/aluno/dashboard/CompactPraticaRecomendadaCard";
import { AlunoQuickActionsStrip } from "@/components/aluno/dashboard/AlunoQuickActionsStrip";
import {
  DashboardContextNotification,
  ContextNotificationData,
} from "@/components/aluno/dashboard/DashboardContextNotification";
import { calcularPlanoDiario, ContextoPlanoDiario } from "@/data/planoDiarioMotor";
import { getServerIdentity } from "@/lib/auth/session";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export default async function AlunoDashboardPage() {
  const identity = await getServerIdentity("aluno");
  const targetAlunoId = identity?.isRealAuth ? (identity.alunoId || "") : (identity?.alunoId || "alu-001");

  const [data, conquistasAluno] = await Promise.all([
    getAlunoDashboardData(targetAlunoId),
    gamificacaoRepository
      .listarConquistasAluno(targetAlunoId)
      .catch(() => []),
  ]);

  const conquistaDestaque = conquistasAluno[0];

  // Busca prática recomendada e pendências da biblioteca interativa
  let atividadeRecomendada = null;
  let totalPraticasPendentes = 0;
  try {
    const supabase = await createServerSupabaseClient();
    if (supabase) {
      const { data: ativs } = await supabase.rpc("listar_atividades_aluno");
      if (ativs && ativs.length > 0) {
        const pendentes = ativs.filter((a: { status_aluno?: string }) => a.status_aluno !== "concluida");
        totalPraticasPendentes = pendentes.length;
        const recomendada = pendentes[0] || ativs[0];
        if (recomendada) {
          atividadeRecomendada = {
            id: recomendada.id,
            titulo: recomendada.titulo,
            nivel: recomendada.nivel,
            categoria: recomendada.categoria,
            tempoEstimadoMinutos: recomendada.tempo_estimado_minutos || 15,
          };
        }
      }
    }
  } catch {
    // fallback seguro se não autenticado
  }

  // Self presentation pendente (apenas se realmente pendente de envio ou reenvio)
  const selfPendente =
    data.selfPresentationAtiva &&
    (data.selfPresentationAtiva.status === "rascunho" ||
      data.selfPresentationAtiva.status === "reenvio_solicitado")
      ? {
          id: data.selfPresentationAtiva.id,
          titulo: "Gravar Self Presentation",
          reenvioSolicitado: data.selfPresentationAtiva.status === "reenvio_solicitado",
          linkDestino: "/aluno/self-presentation",
        }
      : null;

  // Notificação contextual compacta (no máximo 1, priorizando a mais recente)
  let notificacaoContextual: ContextNotificationData | null = null;
  if (data.selfPresentationAtiva && data.selfPresentationAtiva.status === "avaliada") {
    notificacaoContextual = {
      tipo: "parecer",
      titulo: "Seu parecer de nivelamento está disponível",
      linkDestino: `/aluno/self-presentation/${data.selfPresentationAtiva.id}`,
      ctaTexto: "Ver parecer",
    };
  } else if (conquistaDestaque) {
    notificacaoContextual = {
      tipo: "conquista",
      titulo: `Nova conquista desbloqueada: ${conquistaDestaque.modeloNome}`,
      linkDestino: "/aluno/conquistas",
      ctaTexto: "Ver conquista",
    };
  }

  // Monta contexto para o motor determinístico do plano diário (máximo 3 ações reais pendentes)
  const contextoPlano: ContextoPlanoDiario = {
    alunoId: targetAlunoId,
    proximaAula: data.proximaAula
      ? {
          id: data.proximaAula.id,
          titulo: data.proximaAula.titulo,
          data: "2026-10-22",
          horario: data.proximaAula.horario,
          meetingUrl: data.proximaAula.meetingUrl,
          turmaNome: data.proximaAula.modulo,
        }
      : null,
    atividades: data.atividadesPendentes.map((atv) => ({
      id: atv.id,
      titulo: atv.titulo,
      prazoEntrega: atv.duracaoTexto.includes("Prazo:")
        ? atv.duracaoTexto.replace("Prazo: ", "").split("/").reverse().join("-")
        : null,
      concluida: atv.concluida,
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
    selfPresentationPendente: selfPendente,
    flashcards: data.flashcardsResumo
      ? {
          revisoesHoje: data.flashcardsResumo.totalParaRevisarHoje,
          sequenciaDias: data.flashcardsResumo.sequenciaDias,
        }
      : null,
    praticaDiaria: data.praticaDeHoje
      ? {
          id: data.praticaDeHoje.id,
          titulo: data.praticaDeHoje.titulo,
          duracaoMinutos: 5,
        }
      : null,
  };

  const acoesPlano = calcularPlanoDiario(contextoPlano);

  // Calcula total de pendências reais
  const totalPendencias =
    (data.progressoJornada?.criteriosPendentesDescricoes?.length ?? 0) ||
    acoesPlano.length;

  return (
    <div className="w-full max-w-[1360px] mx-auto min-w-0 animate-in fade-in duration-200 space-y-4 sm:space-y-5">
      {/* 1. Notificação Contextual Compacta (se houver) */}
      {notificacaoContextual && (
        <DashboardContextNotification notificacao={notificacaoContextual} />
      )}

      {/* 2. Saudação Compacta + Pills de Status Estilo App */}
      <StudentDashboardGreeting
        nomeAluno={identity ? identity.nomeCompleto : data.aluno.name}
        totalAcoesHoje={acoesPlano.length}
        sequenciaDias={data.flashcardsResumo?.sequenciaDias || 0}
        percentualJornada={
          data.progressoJornada?.percentualConclusaoModulo ?? data.aluno.journeyProgress
        }
      />

      {/* 2.0. Faixa de Acesso Rápido (Carrossel no Mobile / Grid 4 Colunas no Desktop) */}
      <AlunoQuickActionsStrip
        totalPraticasPendentes={totalPraticasPendentes}
        revisoesFlashcards={data.flashcardsResumo?.totalParaRevisarHoje || 0}
      />

      {/* 2.1. Card Pós-Aula: Como foi sua aula? (Pendente de avaliação) */}
      <CompactAvaliacaoPendenteCard alunoId={targetAlunoId} />

      {/* 2.2. Card Prática Recomendada da Biblioteca Interativa */}
      <CompactPraticaRecomendadaCard
        atividade={atividadeRecomendada}
        totalPendentes={totalPraticasPendentes}
        sequenciaDias={data.flashcardsResumo?.sequenciaDias || 1}
      />

      {/* 3. Linha Principal: Próxima Aula (~65%) e Para Hoje (~35%) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-stretch">
        <div className="lg:col-span-8">
          <CompactNextClassCard aula={data.proximaAula} />
        </div>

        {/* Desktop: card completo "Para hoje" com até 3 ações */}
        <div className="hidden lg:block lg:col-span-4">
          <TodayPlanCard acoes={acoesPlano} />
        </div>

        {/* Mobile: card compacto "Seu próximo passo" */}
        <div className="block lg:hidden">
          <MobileNextActionCard acoes={acoesPlano} />
        </div>
      </div>

      {/* 4. Progresso Compacto: Cartão único com módulo, barra de progresso e CTA */}
      <CompactProgressCard
        nomeModulo={data.progressoJornada?.moduloAtualNome ?? data.aluno.currentModule}
        percentual={
          data.progressoJornada?.percentualConclusaoModulo ?? data.aluno.journeyProgress
        }
        streakWeeks={data.aluno.streakWeeks}
        totalPendencias={totalPendencias}
      />
    </div>
  );
}
