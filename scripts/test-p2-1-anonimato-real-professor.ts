import assert from "node:assert";
import fs from "node:fs";
import { execSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";

// Carrega variáveis de ambiente local
try {
  process.loadEnvFile(".env.local");
} catch {
  // Variáveis já no ambiente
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

function runRemoteSql(sql: string): any {
  const tmpFile = `/tmp/test_sql_${Date.now()}.sql`;
  fs.writeFileSync(tmpFile, sql);
  try {
    const raw = execSync(`npx supabase db query --linked --file ${tmpFile}`, {
      encoding: "utf-8",
      stdio: ["pipe", "pipe", "pipe"],
    });
    // Remove cabeçalhos de inicialização
    const jsonStart = raw.indexOf("{");
    if (jsonStart !== -1) {
      const jsonStr = raw.slice(jsonStart);
      return JSON.parse(jsonStr);
    }
    return { rows: [] };
  } finally {
    if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
  }
}

async function runP21TestSuite() {
  console.log("==================================================================");
  console.log("🔒 TESTES OBRIGATÓRIOS: CORREÇÃO P2.1 — ANONIMATO REAL DO PROFESSOR");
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

  // Identificadores reais do banco para o teste transacional
  let prof1UserId = "e52ee6f9-6afa-4a34-bbd0-18d6c7c76dd0";
  let prof1Id = "2e3f2eef-6be7-479d-b143-9a4d97686037";
  let prof2UserId = "b5baa893-ae46-4593-8b78-440d8a715746";
  let aluno1UserId = "e7673b1c-cbad-4b43-890b-cf4688dce579";
  let aluno1Id = "5b49ed76-fd24-434d-8daf-519c5775a825";
  let aluno2UserId = "2c258f6e-972f-4185-a6ea-3a8d04b3b43a";
  let adminUserId = "660640d2-99fc-46e7-8e12-9ef0d67b60ee";
  let testTurmaId = "d148ac7e-8b1c-4a1e-81f1-0eb713bbe9ff";

  // Cria dados de teste para validação
  const testAulaId = "11111111-2222-3333-4444-555555555555";
  const testAvaliacaoId = "99999999-8888-7777-6666-555555555555";

  // Prepara registros de teste em bloco seguro (sob contexto administrativo para permissão total)
  try {
    runRemoteSql(`
      DO $$
      BEGIN
        PERFORM set_config('request.jwt.claims', '{"sub": "${adminUserId}", "role": "service_role"}', true);

        DELETE FROM public.avaliacoes_aulas WHERE id = '${testAvaliacaoId}';
        DELETE FROM public.aulas WHERE id = '${testAulaId}';

        INSERT INTO public.aulas (
          id, turma_id, professor_id, inicio_em, fim_em, status, titulo
        ) VALUES (
          '${testAulaId}', '${testTurmaId}', '${prof1Id}', '2026-11-20 02:00:00+00', '2026-11-20 03:00:00+00', 'concluida', 'Aula de Teste P2.1'
        ) ON CONFLICT (id) DO NOTHING;

        INSERT INTO public.avaliacoes_aulas (
          id, aula_id, aluno_id, professor_id, nota, comentario, status, observacao_interna, created_at
        ) VALUES (
          '${testAvaliacaoId}', '${testAulaId}', '${aluno1Id}', '${prof1Id}', 5, 'Excelente aula teste', 'pendente_analise', 'Nota interna da coordenacao', now()
        ) ON CONFLICT (id) DO NOTHING;
      END $$;
    `);
  } catch (setupErr) {
    console.error("Erro ao configurar dados de teste:", setupErr);
  }

  // -------------------------------------------------------------------------
  // TESTE 1: SELECT direto em avaliacoes_aulas não retorna avaliações ao professor
  // -------------------------------------------------------------------------
  try {
    const res = runRemoteSql(`
      DO $$
      BEGIN
        PERFORM set_config('role', 'authenticated', true);
        PERFORM set_config('request.jwt.claims', '{"sub": "${prof1UserId}", "role": "authenticated"}', true);
      END $$;
      SELECT count(*) as total FROM public.avaliacoes_aulas;
    `);

    const count = parseInt(res.rows[0]?.total ?? "0", 10);
    assert.strictEqual(count, 0, `Professor logado deve ver 0 linhas na tabela base, mas viu ${count}`);
    recordPass("1. SELECT direto em public.avaliacoes_aulas não retorna avaliações ao professor (0 linhas)");
  } catch (err) {
    recordFail("1. SELECT direto pelo professor", err);
  }

  // -------------------------------------------------------------------------
  // TESTE 2: Tentativa de solicitar aluno_id diretamente falha ou retorna zero linhas
  // -------------------------------------------------------------------------
  try {
    const res = runRemoteSql(`
      DO $$
      BEGIN
        PERFORM set_config('role', 'authenticated', true);
        PERFORM set_config('request.jwt.claims', '{"sub": "${prof1UserId}", "role": "authenticated"}', true);
      END $$;
      SELECT id, aluno_id, observacao_interna FROM public.avaliacoes_aulas;
    `);

    assert.strictEqual(res.rows.length, 0, "Consulta de colunas sensíveis pelo professor deve retornar 0 linhas");
    recordPass("2. Tentativa de solicitar aluno_id ou colunas internas diretamente retorna zero linhas");
  } catch (err) {
    recordFail("2. Tentativa de solicitar aluno_id diretamente", err);
  }

  // -------------------------------------------------------------------------
  // TESTE 3: RPC retorna somente avaliações próprias
  // -------------------------------------------------------------------------
  try {
    const res = runRemoteSql(`
      DO $$
      BEGIN
        PERFORM set_config('role', 'authenticated', true);
        PERFORM set_config('request.jwt.claims', '{"sub": "${prof1UserId}", "role": "authenticated"}', true);
      END $$;
      SELECT * FROM public.listar_avaliacoes_professor();
    `);

    assert.ok(res.rows.length >= 1, "RPC deve retornar as avaliações do professor logado");
    const found = res.rows.find((r: any) => r.id === testAvaliacaoId);
    assert.ok(found, "RPC deve incluir a avaliação da aula do professor 1");
    recordPass("3. RPC listar_avaliacoes_professor() retorna somente avaliações do professor logado");
  } catch (err) {
    recordFail("3. RPC retorna avaliações próprias", err);
  }

  // -------------------------------------------------------------------------
  // TESTE 4: RPC não contém aluno_id no contrato de retorno
  // -------------------------------------------------------------------------
  try {
    const res = runRemoteSql(`
      DO $$
      BEGIN
        PERFORM set_config('role', 'authenticated', true);
        PERFORM set_config('request.jwt.claims', '{"sub": "${prof1UserId}", "role": "authenticated"}', true);
      END $$;
      SELECT * FROM public.listar_avaliacoes_professor() WHERE id = '${testAvaliacaoId}';
    `);

    const row = res.rows[0];
    assert.ok(row, "Linha da avaliação deve ser retornada");
    assert.strictEqual(row.aluno_id, undefined, "Coluna 'aluno_id' NÃO DEVE existir no retorno da RPC");
    recordPass("4. RPC não contém aluno_id no contrato de retorno");
  } catch (err) {
    recordFail("4. Ausência de aluno_id no contrato da RPC", err);
  }

  // -------------------------------------------------------------------------
  // TESTE 5: RPC não contém nome ou e-mail do aluno
  // -------------------------------------------------------------------------
  try {
    const res = runRemoteSql(`
      DO $$
      BEGIN
        PERFORM set_config('role', 'authenticated', true);
        PERFORM set_config('request.jwt.claims', '{"sub": "${prof1UserId}", "role": "authenticated"}', true);
      END $$;
      SELECT * FROM public.listar_avaliacoes_professor() WHERE id = '${testAvaliacaoId}';
    `);

    const row = res.rows[0];
    assert.strictEqual(row.aluno_nome, undefined, "Coluna 'aluno_nome' não deve existir");
    assert.strictEqual(row.nome_aluno, undefined, "Coluna 'nome_aluno' não deve existir");
    assert.strictEqual(row.aluno_email, undefined, "Coluna 'aluno_email' não deve existir");
    assert.strictEqual(row.email_aluno, undefined, "Coluna 'email_aluno' não deve existir");
    recordPass("5. RPC não contém nome ou e-mail do aluno em nenhum campo");
  } catch (err) {
    recordFail("5. Ausência de nome ou e-mail do aluno", err);
  }

  // -------------------------------------------------------------------------
  // TESTE 6: RPC não contém campos internos (observacao_interna, analisado_por, invalidado_por)
  // -------------------------------------------------------------------------
  try {
    const res = runRemoteSql(`
      DO $$
      BEGIN
        PERFORM set_config('role', 'authenticated', true);
        PERFORM set_config('request.jwt.claims', '{"sub": "${prof1UserId}", "role": "authenticated"}', true);
      END $$;
      SELECT * FROM public.listar_avaliacoes_professor() WHERE id = '${testAvaliacaoId}';
    `);

    const row = res.rows[0];
    assert.strictEqual(row.observacao_interna, undefined, "observacao_interna não deve ser exposta");
    assert.strictEqual(row.analisado_por, undefined, "analisado_por não deve ser exposto");
    assert.strictEqual(row.analisado_em, undefined, "analisado_em não deve ser exposto");
    assert.strictEqual(row.invalidado_por, undefined, "invalidado_por não deve ser exposto");
    assert.strictEqual(row.justificativa_invalidacao, undefined, "justificativa_invalidacao não deve ser exposta");
    recordPass("6. RPC não contém campos administrativos ou observações internas");
  } catch (err) {
    recordFail("6. Ausência de campos internos", err);
  }

  // -------------------------------------------------------------------------
  // TESTE 7: Professor não consulta avaliações de outro professor
  // -------------------------------------------------------------------------
  try {
    const res = runRemoteSql(`
      DO $$
      BEGIN
        PERFORM set_config('role', 'authenticated', true);
        PERFORM set_config('request.jwt.claims', '{"sub": "${prof2UserId}", "role": "authenticated"}', true);
      END $$;
      SELECT * FROM public.listar_avaliacoes_professor() WHERE id = '${testAvaliacaoId}';
    `);

    assert.strictEqual(res.rows.length, 0, "Professor 2 não deve ver a avaliação de aula do Professor 1");
    recordPass("7. Isolamento rigoroso: Professor 2 não visualiza avaliações do Professor 1");
  } catch (err) {
    recordFail("7. Isolamento entre professores", err);
  }

  // -------------------------------------------------------------------------
  // TESTE 8: Administrador continua vendo dados completos
  // -------------------------------------------------------------------------
  try {
    const res = runRemoteSql(`
      DO $$
      BEGIN
        PERFORM set_config('role', 'authenticated', true);
        PERFORM set_config('request.jwt.claims', '{"sub": "${adminUserId}", "role": "authenticated"}', true);
      END $$;
      SELECT id, aluno_id, observacao_interna FROM public.avaliacoes_aulas WHERE id = '${testAvaliacaoId}';
    `);

    assert.strictEqual(res.rows.length, 1, "Administrador deve ter acesso total à tabela avaliacoes_aulas");
    assert.strictEqual(res.rows[0].aluno_id, aluno1Id, "Administrador deve conseguir visualizar aluno_id");
    assert.strictEqual(res.rows[0].observacao_interna, "Nota interna da coordenacao", "Admin visualiza observacao_interna");
    recordPass("8. Administrador continua acessando dados completos e observações internas");
  } catch (err) {
    recordFail("8. Acesso administrativo completo", err);
  }

  // -------------------------------------------------------------------------
  // TESTE 9: Aluno continua vendo somente suas próprias avaliações
  // -------------------------------------------------------------------------
  try {
    // Aluno 1 consulta a sua avaliação
    const resAluno1 = runRemoteSql(`
      DO $$
      BEGIN
        PERFORM set_config('role', 'authenticated', true);
        PERFORM set_config('request.jwt.claims', '{"sub": "${aluno1UserId}", "role": "authenticated"}', true);
      END $$;
      SELECT id, aluno_id FROM public.avaliacoes_aulas WHERE id = '${testAvaliacaoId}';
    `);
    assert.strictEqual(resAluno1.rows.length, 1, "Aluno 1 deve ver sua própria avaliação");

    // Aluno 2 tenta consultar a avaliação do Aluno 1
    const resAluno2 = runRemoteSql(`
      DO $$
      BEGIN
        PERFORM set_config('role', 'authenticated', true);
        PERFORM set_config('request.jwt.claims', '{"sub": "${aluno2UserId}", "role": "authenticated"}', true);
      END $$;
      SELECT id, aluno_id FROM public.avaliacoes_aulas WHERE id = '${testAvaliacaoId}';
    `);
    assert.strictEqual(resAluno2.rows.length, 0, "Aluno 2 não deve ver a avaliação do Aluno 1");
    recordPass("9. Aluno visualiza exclusivamente suas próprias avaliações (isolamento discente)");
  } catch (err) {
    recordFail("9. Isolamento discente", err);
  }

  // -------------------------------------------------------------------------
  // TESTE 10: Dashboard do professor consome exclusivamente a RPC
  // -------------------------------------------------------------------------
  try {
    const pageContent = fs.readFileSync("src/app/professor/avaliacoes/page.tsx", "utf-8");
    assert.ok(
      !pageContent.includes('.from("avaliacoes_aulas")'),
      "src/app/professor/avaliacoes/page.tsx NÃO DEVE consultar a tabela avaliacoes_aulas diretamente"
    );
    assert.ok(
      pageContent.includes('rpc("listar_avaliacoes_professor")') || pageContent.includes('fetch("/api/professor/avaliacoes")'),
      "Dashboard do professor deve consumir exclusivamente a RPC listar_avaliacoes_professor"
    );

    const apiContent = fs.readFileSync("src/app/api/professor/avaliacoes/route.ts", "utf-8");
    assert.ok(
      !apiContent.includes('.from("avaliacoes_aulas")'),
      "src/app/api/professor/avaliacoes/route.ts NÃO DEVE consultar a tabela avaliacoes_aulas diretamente"
    );
    assert.ok(
      apiContent.includes('rpc("listar_avaliacoes_professor")'),
      "API do professor deve consumir exclusivamente listar_avaliacoes_professor"
    );

    recordPass("10. Dashboard e API do professor consomem exclusivamente a RPC sanitizada");
  } catch (err) {
    recordFail("10. Consumo exclusivo da RPC no dashboard", err);
  }

  // -------------------------------------------------------------------------
  // TESTE 11: Média, distribuição e filtros continuam funcionando
  // -------------------------------------------------------------------------
  try {
    const pageContent = fs.readFileSync("src/app/professor/avaliacoes/page.tsx", "utf-8");
    assert.ok(pageContent.includes("mediaGeral"), "Página do professor deve calcular e exibir mediaGeral");
    assert.ok(pageContent.includes("distribuicao"), "Página do professor deve calcular e exibir distribuição 1..5");
    assert.ok(pageContent.includes("filtroPeriodo"), "Filtro de período deve permanecer ativo");
    assert.ok(pageContent.includes("filtroNota"), "Filtro de nota por estrelas deve permanecer ativo");
    assert.ok(pageContent.includes("filtroTurma"), "Filtro de turma deve permanecer ativo");

    recordPass("11. Média de satisfação, barras de distribuição 1..5 e filtros preservados");
  } catch (err) {
    recordFail("11. Métricas e filtros funcionais", err);
  }

  // Limpeza dos dados de teste
  try {
    runRemoteSql(`
      DO $$
      BEGIN
        PERFORM set_config('request.jwt.claims', '{"sub": "${adminUserId}", "role": "service_role"}', true);

        DELETE FROM public.avaliacoes_aulas WHERE id = '${testAvaliacaoId}';
        DELETE FROM public.aulas WHERE id = '${testAulaId}';
      END $$;
    `);
  } catch {}

  console.log("\n==================================================================");
  console.log(`📊 RESULTADO DA SUÍTE P2.1: ${passed} PASSARAM | ${failed} FALHARAM`);
  console.log("==================================================================\n");

  if (failed > 0) {
    process.exit(1);
  }
}

runP21TestSuite().catch((err) => {
  console.error("Falha fatal na execução da suíte P2.1:", err);
  process.exit(1);
});
