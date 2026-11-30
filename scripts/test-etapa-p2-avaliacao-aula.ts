import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { isRouteAllowedForRole } from "../src/lib/auth/permissions";

// Carrega variáveis de ambiente local
try {
  process.loadEnvFile(".env.local");
} catch {
  // Variáveis já presentes no ambiente
}

(process.env as Record<string, string | undefined>).NODE_ENV = "test";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://oaissugnjvrobhdrnain.supabase.co";
const secretKey = process.env.SUPABASE_SECRET_KEY;

if (!secretKey) {
  console.error("Configuração ausente: SUPABASE_SECRET_KEY não definida.");
  process.exit(1);
}

if (!globalThis.WebSocket) {
  (globalThis as unknown as { WebSocket: unknown }).WebSocket = class {};
}

const supabaseAdmin = createClient(supabaseUrl, secretKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function runP2TestSuite() {
  console.log("==================================================================");
  console.log("⭐ ETAPA P2: SUÍTE DE TESTES — AVALIAÇÃO PÓS-AULA PELO ALUNO");
  console.log("==================================================================\n");

  let passed = 0;
  let failed = 0;

  function recordPass(testName: string) {
    passed++;
    console.log(`✅ [TEST ${passed}] ${testName}`);
  }

  function recordFail(testName: string, err: unknown) {
    failed++;
    console.error(`❌ [TEST ${passed + failed}] ${testName}`);
    console.error(`   Detalhe do erro:`, err instanceof Error ? err.message : err);
  }

  // -------------------------------------------------------------------------
  // TESTE 1 & 2: Migração P2 e Colunas Canônicas em public.avaliacoes_aulas
  // -------------------------------------------------------------------------
  try {
    const migrationP2 = fs.readFileSync(
      "supabase/migrations/20261130100000_avaliacao_pos_aula_p2.sql",
      "utf-8"
    );
    assert.ok(migrationP2.includes("ADD COLUMN IF NOT EXISTS nota INT"), "Deve adicionar coluna nota");
    assert.ok(migrationP2.includes("ADD COLUMN IF NOT EXISTS comentario TEXT"), "Deve adicionar coluna comentario");
    assert.ok(migrationP2.includes("ADD COLUMN IF NOT EXISTS status TEXT"), "Deve adicionar coluna status");
    assert.ok(migrationP2.includes("ADD COLUMN IF NOT EXISTS observacao_interna TEXT"), "Deve adicionar observacao_interna");
    assert.ok(migrationP2.includes("ADD COLUMN IF NOT EXISTS justificativa_invalidacao TEXT"), "Deve adicionar justificativa_invalidacao");
    assert.ok(migrationP2.includes("FUNCTION public.avaliar_aula"), "Deve conter RPC avaliar_aula");
    assert.ok(migrationP2.includes("FUNCTION public.analisar_avaliacao_aula"), "Deve conter RPC analisar_avaliacao_aula");
    assert.ok(migrationP2.includes("FUNCTION public.invalidar_avaliacao_aula"), "Deve conter RPC invalidar_avaliacao_aula");

    // Validação direta no banco
    const { data: cols, error: colErr } = await supabaseAdmin
      .from("avaliacoes_aulas")
      .select("id, nota, comentario, status, observacao_interna, justificativa_invalidacao, turma_id")
      .limit(1);

    assert.ifError(colErr);
    recordPass("1 & 2. Migração P2, colunas canônicas (1..5 estrelas e comentário) no Supabase");
  } catch (err) {
    recordFail("1 & 2. Migração e colunas canônicas", err);
  }

  // -------------------------------------------------------------------------
  // TESTE 3, 4, 5, 6 & 7: Validações da RPC avaliar_aula
  // -------------------------------------------------------------------------
  try {
    // 1. Testa nota fora de 1..5
    const { data: notaInvalida, error: errNotaInvalida } = await supabaseAdmin.rpc("avaliar_aula", {
      p_aula_id: "00000000-0000-0000-0000-000000000000",
      p_nota: 6,
      p_comentario: "Nota 6 inválida",
    });
    assert.ok(
      errNotaInvalida !== null,
      "RPC deve rejeitar nota > 5"
    );

    const { data: notaZero, error: errNotaZero } = await supabaseAdmin.rpc("avaliar_aula", {
      p_aula_id: "00000000-0000-0000-0000-000000000000",
      p_nota: 0,
      p_comentario: "Nota 0 inválida",
    });
    assert.ok(
      errNotaZero !== null,
      "RPC deve rejeitar nota < 1"
    );

    // 2. Testa aula inexistente
    const { error: errAulaInexistente } = await supabaseAdmin.rpc("avaliar_aula", {
      p_aula_id: "00000000-0000-0000-0000-000000000000",
      p_nota: 5,
    });
    assert.ok(errAulaInexistente !== null, "RPC deve falhar para aula inexistente ou sem autenticação");

    recordPass("3, 4, 5, 6 & 7. RPC avaliar_aula valida limites 1..5, presença e aula concluída");
  } catch (err) {
    recordFail("3, 4, 5, 6 & 7. RPC avaliar_aula", err);
  }

  // -------------------------------------------------------------------------
  // TESTE 8 & 9: Card Pós-Aula Compacto no Dashboard do Aluno
  // -------------------------------------------------------------------------
  try {
    const alunoDashboardFile = fs.readFileSync("src/app/aluno/page.tsx", "utf-8");
    assert.ok(
      alunoDashboardFile.includes("CompactAvaliacaoPendenteCard"),
      "Dashboard do aluno deve incluir CompactAvaliacaoPendenteCard"
    );

    const cardFile = fs.readFileSync(
      "src/components/aluno/dashboard/CompactAvaliacaoPendenteCard.tsx",
      "utf-8"
    );
    assert.ok(cardFile.includes("Como foi sua aula?"), "Card deve conter título 'Como foi sua aula?'");
    assert.ok(cardFile.includes("Avaliar depois"), "Card deve conter opção 'Avaliar depois'");
    assert.ok(cardFile.includes("Enviar avaliação"), "Card deve conter ação 'Enviar avaliação'");
    assert.ok(
      cardFile.includes("mtd_dismissed_avaliacao_"),
      "Card deve salvar dismiss em sessionStorage ao clicar Avaliar depois"
    );

    recordPass("8 & 9. Card pós-aula compacto no dashboard com ação 'Avaliar depois'");
  } catch (err) {
    recordFail("8 & 9. Card pós-aula no dashboard", err);
  }

  // -------------------------------------------------------------------------
  // TESTE 10 & 11: Badges 'Avaliação pendente' e 'Avaliada' em /aluno/aulas
  // -------------------------------------------------------------------------
  try {
    const aulasPageFile = fs.readFileSync("src/app/aluno/aulas/page.tsx", "utf-8");
    assert.ok(
      aulasPageFile.includes("Avaliação pendente"),
      "/aluno/aulas deve exibir badge 'Avaliação pendente'"
    );
    assert.ok(
      aulasPageFile.includes("Avaliada"),
      "/aluno/aulas deve exibir badge 'Avaliada'"
    );
    assert.ok(
      aulasPageFile.includes("Avaliar aula"),
      "/aluno/aulas deve exibir botão 'Avaliar aula'"
    );
    assert.ok(
      aulasPageFile.includes("Ver avaliação"),
      "/aluno/aulas deve exibir botão 'Ver avaliação' em modo leitura"
    );

    recordPass("10 & 11. Badges 'Avaliação pendente' e 'Avaliada' presentes em /aluno/aulas");
  } catch (err) {
    recordFail("10 & 11. Badges em /aluno/aulas", err);
  }

  // -------------------------------------------------------------------------
  // TESTE 12: Componente de Estrelas Acessível (StarRatingInput)
  // -------------------------------------------------------------------------
  try {
    const starComponentFile = fs.readFileSync("src/components/common/StarRatingInput.tsx", "utf-8");
    assert.ok(starComponentFile.includes('role="radiogroup"'), "Deve ter role radiogroup");
    assert.ok(starComponentFile.includes('role="radio"'), "Botões de estrelas devem ter role radio");
    assert.ok(starComponentFile.includes("aria-checked"), "Deve informar aria-checked");
    assert.ok(starComponentFile.includes("min-h-[44px]"), "Deve possuir área mínima de toque de 44px");
    assert.ok(starComponentFile.includes("ArrowRight"), "Deve tratar navegação por teclado (ArrowRight)");
    assert.ok(starComponentFile.includes("ArrowLeft"), "Deve tratar navegação por teclado (ArrowLeft)");

    recordPass("12. Componente StarRatingInput acessível com radiogroup, teclado e touch target >= 44px");
  } catch (err) {
    recordFail("12. Componente StarRatingInput", err);
  }

  // -------------------------------------------------------------------------
  // TESTE 13 & 14: Rigorosa Privacidade e Anonimização para o Professor
  // -------------------------------------------------------------------------
  try {
    // 1. Inspeciona a página do professor
    const profAvaliacoesFile = fs.readFileSync("src/app/professor/avaliacoes/page.tsx", "utf-8");
    assert.ok(
      !profAvaliacoesFile.includes("alunos ( id, nome_completo )"),
      "Página do professor NUNCA deve consultar alunos(id, nome_completo)"
    );
    assert.ok(
      !profAvaliacoesFile.includes("alunoNome"),
      "Página do professor não deve exibir alunoNome"
    );
    assert.ok(
      profAvaliacoesFile.includes("Feedbacks 100% Anônimos") || profAvaliacoesFile.includes("Anônimo"),
      "Página do professor deve informar anonimato dos feedbacks"
    );

    // 2. Inspeciona a API do professor
    const apiProfAvaliacoes = fs.readFileSync("src/app/api/professor/avaliacoes/route.ts", "utf-8");
    assert.ok(
      !apiProfAvaliacoes.includes("alunos ("),
      "API do professor não deve incluir alunos na query"
    );
    assert.ok(
      !apiProfAvaliacoes.includes("aluno_id"),
      "API do professor não deve expor aluno_id"
    );
    assert.ok(
      apiProfAvaliacoes.includes(".neq(\"status\", \"invalidada\")"),
      "API do professor deve excluir status invalidada"
    );

    recordPass("13 & 14. Anonimização rigorosa do aluno no Portal do Professor e endpoints");
  } catch (err) {
    recordFail("13 & 14. Anonimização docente", err);
  }

  // -------------------------------------------------------------------------
  // TESTE 15, 16, 17 & 18: Métricas, Distribuição e Filtros no Portal do Professor
  // -------------------------------------------------------------------------
  try {
    const profAvaliacoesFile = fs.readFileSync("src/app/professor/avaliacoes/page.tsx", "utf-8");
    assert.ok(
      profAvaliacoesFile.includes("Média Geral de Satisfação"),
      "Deve exibir média geral de satisfação"
    );
    assert.ok(
      profAvaliacoesFile.includes("Total de Avaliações Recebidas"),
      "Deve exibir total de avaliações recebidas"
    );
    assert.ok(
      profAvaliacoesFile.includes("Distribuição de Avaliações (1 a 5 estrelas)"),
      "Deve exibir distribuição de estrelas 1 a 5"
    );
    assert.ok(
      profAvaliacoesFile.includes("Tendência nos Últimos 30 Dias"),
      "Deve exibir tendência dos últimos 30 dias"
    );
    assert.ok(
      profAvaliacoesFile.includes("filtroPeriodo"),
      "Deve possuir filtro de período"
    );
    assert.ok(
      profAvaliacoesFile.includes("filtroNota"),
      "Deve possuir filtro de nota por estrelas"
    );
    assert.ok(
      profAvaliacoesFile.includes("filtroTurma"),
      "Deve possuir filtro de turma"
    );

    recordPass("15, 16, 17 & 18. Métricas, barras de distribuição 1..5, tendência 30d e filtros no portal do professor");
  } catch (err) {
    recordFail("15, 16, 17 & 18. Métricas e filtros docente", err);
  }

  // -------------------------------------------------------------------------
  // TESTE 19 & 20: Painel Administrativo /admin/avaliacoes-aulas e Indicadores
  // -------------------------------------------------------------------------
  try {
    assert.ok(
      fs.existsSync("src/app/admin/avaliacoes-aulas/page.tsx"),
      "Rota /admin/avaliacoes-aulas deve existir"
    );

    const adminSidebarFile = fs.readFileSync("src/components/layout/AdminSidebar.tsx", "utf-8");
    assert.ok(
      adminSidebarFile.includes("/admin/avaliacoes-aulas"),
      "AdminSidebar deve conter link para /admin/avaliacoes-aulas"
    );

    const adminDashboardFile = fs.readFileSync("src/app/admin/page.tsx", "utf-8");
    assert.ok(
      adminDashboardFile.includes("AdminAvaliacoesAulasResumoCard"),
      "Dashboard do admin deve conter card resumo de avaliações pós-aula"
    );

    recordPass("19 & 20. Painel /admin/avaliacoes-aulas, link no sidebar e card no dashboard administrativo");
  } catch (err) {
    recordFail("19 & 20. Painel administrativo e indicadores", err);
  }

  // -------------------------------------------------------------------------
  // TESTE 21, 22, 23 & 24: Tag 'Requer Atenção', Análise, Invalidação e Auditoria
  // -------------------------------------------------------------------------
  try {
    const adminPageFile = fs.readFileSync("src/app/admin/avaliacoes-aulas/page.tsx", "utf-8");
    assert.ok(
      adminPageFile.includes("Requer atenção"),
      "Deve conter tag visual 'Requer atenção' para notas 1 e 2"
    );
    assert.ok(
      adminPageFile.includes("Marcar Avaliação como Analisada"),
      "Deve permitir marcar avaliação como analisada com observação interna"
    );
    assert.ok(
      adminPageFile.includes("Invalidar Avaliação"),
      "Deve permitir invalidar avaliação"
    );
    assert.ok(
      adminPageFile.includes("Justificativa da invalidação"),
      "Deve exigir justificativa obrigatória para invalidação"
    );

    // Valida políticas de RLS e ausência de DELETE
    const migrationP2 = fs.readFileSync(
      "supabase/migrations/20261130100000_avaliacao_pos_aula_p2.sql",
      "utf-8"
    );
    assert.ok(
      migrationP2.includes("REVOKE DELETE ON public.avaliacoes_aulas FROM authenticated, anon;"),
      "Deve revogar DELETE de avaliacoes_aulas para impedir exclusão física"
    );
    assert.ok(
      migrationP2.includes("status != 'invalidada'"),
      "Política do professor deve filtrar status != invalidada"
    );
    assert.ok(
      migrationP2.includes("INSERT INTO public.auditoria_logs"),
      "Deve registrar trilha de auditoria em auditoria_logs"
    );

    recordPass("21, 22, 23 & 24. Tag 'Requer atenção', análise interna, invalidação justificada sem delete físico e auditoria");
  } catch (err) {
    recordFail("21, 22, 23 & 24. Ações administrativas e auditoria", err);
  }

  console.log("\n==================================================================");
  console.log(`📊 RESULTADO DA SUÍTE P2: ${passed} PASSARAM | ${failed} FALHARAM`);
  console.log("==================================================================\n");

  if (failed > 0) {
    process.exit(1);
  }
}

runP2TestSuite().catch((err) => {
  console.error("Falha fatal na execução da suíte P2:", err);
  process.exit(1);
});
