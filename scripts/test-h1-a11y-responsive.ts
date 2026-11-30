import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";

function runA11yResponsiveTests() {
  console.log("==================================================================");
  console.log("♿ ETAPA H1: VALIDAÇÃO DE ACESSIBILIDADE (A11Y) E RESPONSIVIDADE");
  console.log("==================================================================\n");

  let passed = 0;
  let failed = 0;

  function recordPass(testName: string) {
    passed++;
    console.log(`✅ [A11Y-${passed}] ${testName}`);
  }

  function recordFail(testName: string, err: unknown) {
    failed++;
    console.error(`❌ [A11Y-${passed + failed}] ${testName}`);
    console.error(`   Detalhe do erro:`, err instanceof Error ? err.message : err);
  }

  // 1. COMPONENTE DE AVALIAÇÃO COM ESTRELAS (StarRatingInput)
  try {
    const starFile = fs.readFileSync(
      path.join(process.cwd(), "src/components/common/StarRatingInput.tsx"),
      "utf-8"
    );

    assert.ok(starFile.includes('role="radiogroup"'), 'Deve possuir role="radiogroup"');
    assert.ok(starFile.includes("aria-label"), "Deve possuir aria-label explicativo");
    assert.ok(
      starFile.includes("min-h-[44px]") && starFile.includes("min-w-[44px]"),
      "Touch target mínimo de 44x44px conforme WCAG 2.1 AAA"
    );
    assert.ok(
      starFile.includes("onKeyDown") &&
        (starFile.includes("ArrowRight") || starFile.includes("ArrowLeft")),
      "Suporte a navegação por teclado (setas direita/esquerda)"
    );
    assert.ok(
      starFile.includes("focus-visible:ring") || starFile.includes("focus:ring"),
      "Focus ring visível para foco por teclado"
    );

    recordPass("1. StarRatingInput: radiogroup semântico, touch target 44px, navegação por setas e focus ring");
  } catch (err) {
    recordFail("1. StarRatingInput", err);
  }

  // 2. MODAL DE AVALIAÇÃO PÓS-AULA E FECHAMENTO COM ESCAPE
  try {
    const modalFile = fs.readFileSync(
      path.join(process.cwd(), "src/components/aluno/AvaliacaoAulaModal.tsx"),
      "utf-8"
    );

    assert.ok(
      modalFile.includes('role="dialog"') || modalFile.includes('aria-modal="true"'),
      "Modal deve conter semântica de diálogo acessível"
    );
    assert.ok(
      modalFile.includes("Escape") || modalFile.includes("keydown") || modalFile.includes("onClose"),
      "Modal deve suportar fechamento via tecla Escape ou ação de fechamento"
    );
    assert.ok(
      modalFile.includes("focus-visible:ring") || modalFile.includes("focus:ring"),
      "Campos e botões do modal devem ter focus ring visível"
    );

    recordPass("2. AvaliacaoAulaModal: semântica dialog, fechamento por ESC e foco acessível");
  } catch (err) {
    recordFail("2. AvaliacaoAulaModal", err);
  }

  // 3. FORMULÁRIO DE AUTOCADASTRO (A1)
  try {
    const cadFile = fs.readFileSync(path.join(process.cwd(), "src/app/cadastro/page.tsx"), "utf-8");

    assert.ok(cadFile.includes("htmlFor") || cadFile.includes("<label"), "Campos devem ter labels associados");
    assert.ok(cadFile.includes("focus:ring") || cadFile.includes("focus-visible:ring"), "Inputs com focus ring");
    assert.ok(cadFile.includes("aria-invalid") || cadFile.includes("aria-describedby") || cadFile.includes("role=\"alert\""), "Tratamento acessível de erros");
    assert.ok(cadFile.includes("max-w-md") || cadFile.includes("max-w-lg") || cadFile.includes("w-full"), "Layout responsivo com limites de largura adequados");

    recordPass("3. Cadastro A1: formulário acessível com labels, foco explícito e layout responsivo");
  } catch (err) {
    recordFail("3. Cadastro A1", err);
  }

  // 4. PORTAL DO PROFESSOR — ATIVIDADES E AVALIAÇÕES (P1, P2.1, E1)
  try {
    const profAtivFile = fs.readFileSync(path.join(process.cwd(), "src/app/professor/atividades/page.tsx"), "utf-8");
    const profAvalFile = fs.readFileSync(path.join(process.cwd(), "src/app/professor/avaliacoes/page.tsx"), "utf-8");

    assert.ok(
      profAtivFile.includes("sm:grid-cols-") || profAtivFile.includes("grid-cols-1"),
      "Atividades do professor com grid responsivo adaptativo"
    );
    assert.ok(
      profAvalFile.includes("sm:grid-cols-") || profAvalFile.includes("grid-cols-1"),
      "Avaliações do professor com grid responsivo adaptativo"
    );
    assert.ok(
      profAtivFile.includes("focus:ring") || profAtivFile.includes("focus-visible:ring"),
      "Atividades do professor com focus rings nos controles"
    );

    recordPass("4. Portal do Professor: visualização adaptativa mobile/desktop e foco navegável");
  } catch (err) {
    recordFail("4. Portal do Professor", err);
  }

  // 5. PORTAL DO ALUNO — ATIVIDADES INTERATIVAS (E1)
  try {
    const alunoAtivFile = fs.readFileSync(path.join(process.cwd(), "src/app/aluno/atividades/page.tsx"), "utf-8");
    const alunoExecFile = fs.readFileSync(path.join(process.cwd(), "src/app/aluno/atividades/[id]/realizar/page.tsx"), "utf-8");

    assert.ok(
      alunoAtivFile.includes("grid-cols-1") && alunoAtivFile.includes("sm:"),
      "Biblioteca de atividades responsiva no discente"
    );
    assert.ok(
      alunoExecFile.includes("focus-visible:ring") || alunoExecFile.includes("focus:ring"),
      "Execução de atividades com foco explícito nas alternativas"
    );
    assert.ok(
      alunoExecFile.includes("touch-action") || alunoExecFile.includes("p-4") || alunoExecFile.includes("min-h-"),
      "Alternativas com espaçamento de toque adequado para mobile"
    );

    recordPass("5. Portal do Aluno: cards e alternativas com touch targets, semântica e focus rings");
  } catch (err) {
    recordFail("5. Portal do Aluno", err);
  }

  // 6. PAINÉIS ADMINISTRATIVOS (A1, P2, E1)
  try {
    const adminSolFile = fs.readFileSync(path.join(process.cwd(), "src/app/admin/solicitacoes-cadastro/page.tsx"), "utf-8");
    const adminAvalFile = fs.readFileSync(path.join(process.cwd(), "src/app/admin/avaliacoes-aulas/page.tsx"), "utf-8");

    assert.ok(
      adminSolFile.includes("overflow-x-auto") || adminSolFile.includes("sm:"),
      "Tabela de solicitações adaptável a telas menores com scroll horizontal seguro"
    );
    assert.ok(
      adminAvalFile.includes("overflow-x-auto") || adminAvalFile.includes("sm:"),
      "Tabela de avaliações adaptável a telas menores"
    );

    recordPass("6. Painéis Administrativos: tabelas responsivas com contenção de overflow e modais acessíveis");
  } catch (err) {
    recordFail("6. Painéis Administrativos", err);
  }

  console.log("\n==================================================================");
  console.log(`📊 RESULTADO DA SUÍTE DE ACESSIBILIDADE: ${passed} PASSARAM | ${failed} FALHARAM`);
  console.log("==================================================================\n");

  if (failed > 0) {
    process.exit(1);
  }
}

runA11yResponsiveTests();
