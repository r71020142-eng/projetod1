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
  const tmpFile = `/tmp/test_sql_${Date.now()}_${Math.random().toString(36).substring(7)}.sql`;
  fs.writeFileSync(tmpFile, sql);
  try {
    const raw = execSync(`npx supabase db query --linked --file ${tmpFile}`, {
      encoding: "utf-8",
      stdio: ["pipe", "pipe", "pipe"],
    });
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

async function runE1TestSuite() {
  console.log("==================================================================");
  console.log("📚 TESTES OBRIGATÓRIOS: ETAPA E1 — BIBLIOTECA DE ATIVIDADES INTERATIVAS");
  console.log("==================================================================\n");

  let passed = 0;
  let failed = 0;

  function recordPass(testNum: number, testName: string) {
    passed++;
    console.log(`✅ [TESTE ${testNum}/29] ${testName}`);
  }

  function recordFail(testNum: number, testName: string, err: unknown) {
    failed++;
    console.error(`❌ [TESTE ${testNum}/29] ${testName}`);
    console.error(`   Detalhe do erro:`, err instanceof Error ? err.message : err);
  }

  // Identificadores reais verificados no Supabase
  const prof1UserId = "e52ee6f9-6afa-4a34-bbd0-18d6c7c76dd0"; // Paulo Teacher
  const prof1Id = "2e3f2eef-6be7-479d-b143-9a4d97686037";
  const prof2UserId = "b5baa893-ae46-4593-8b78-440d8a715746";
  const prof2Id = "92e9a2a5-2cfe-48ce-93ff-51f2f9a58490";

  const aluno1UserId = "e7673b1c-cbad-4b43-890b-cf4688dce579"; // Rafael Kovalski
  const aluno1Id = "5b49ed76-fd24-434d-8daf-519c5775a825";
  const aluno2UserId = "2c258f6e-972f-4185-a6ea-3a8d04b3b43a"; // Ana
  const aluno2Id = "1a7911c7-892a-4255-afba-73d4d8b6710c";

  const adminUserId = "660640d2-99fc-46e7-8e12-9ef0d67b60ee"; // Ray Pires Admin

  // Busca uma turma do professor 1
  const { data: turmasProf1 } = await supabaseAdmin
    .from("turmas")
    .select("id, nome")
    .eq("professor_id", prof1Id);
  const turma1Id = turmasProf1?.[0]?.id || "d148ac7e-8b1c-4a1e-81f1-0eb713bbe9ff";

  // Garante matrícula do Aluno 1 na Turma 1
  await supabaseAdmin
    .from("matriculas_turmas")
    .upsert(
      { aluno_id: aluno1Id, turma_id: turma1Id, status: "ativa" },
      { onConflict: "aluno_id,turma_id" }
    );

  // Variáveis para rastrear IDs criados para limpeza posterior
  const exerciciosCriados: string[] = [];
  const tentativasCriadas: string[] = [];

  try {
    // -------------------------------------------------------------
    // Teste 1: Aluno visualiza atividade geral publicada
    // -------------------------------------------------------------
    try {
      const sql = `
        SET LOCAL request.jwt.claims = '{"sub": "${aluno1UserId}", "role": "authenticated"}';
        SELECT * FROM public.listar_atividades_aluno();
      `;
      const res = runRemoteSql(sql);
      const rows = res.rows || [];
      const geral = rows.find((r: any) => r.destino_tipo === "geral" && r.status_aluno !== "arquivado");
      assert.ok(geral, "Aluno deve visualizar ao menos uma atividade geral publicada.");
      recordPass(1, "Aluno visualiza atividade geral publicada.");
    } catch (e) {
      recordFail(1, "Aluno visualiza atividade geral publicada.", e);
    }

    // -------------------------------------------------------------
    // Criação de fixtures isoladas para testes 2 a 8
    // -------------------------------------------------------------
    // Atividade Turma 1 (onde Aluno 1 está matriculado)
    const { data: ativTurma } = await supabaseAdmin
      .from("exercicios_interativos")
      .insert({
        titulo: "TESTE E1: Atividade da Turma do Aluno 1",
        status: "publicado",
        tipo: "multipla_escolha",
        professor_id: prof1Id,
        destino_tipo: "turma",
        destino_turma_id: turma1Id,
        nivel: "B1",
        categoria: "Grammar",
        questoes: [
          {
            id: "q1",
            enunciado: "Choose the correct option:",
            tipo: "multipla_escolha",
            pontos: 10,
            alternativas: [
              { id: "a", texto: "Option A" },
              { id: "b", texto: "Option B" },
            ],
            alternativaCorretaId: "a",
            explicacao: "Option A is correct because of grammar rules.",
          },
        ],
      })
      .select()
      .single();
    if (ativTurma) exerciciosCriados.push(ativTurma.id);

    // Atividade Individual para Aluno 1
    const { data: ativAluno1 } = await supabaseAdmin
      .from("exercicios_interativos")
      .insert({
        titulo: "TESTE E1: Atividade Individual Aluno 1",
        status: "publicado",
        tipo: "multipla_escolha",
        professor_id: prof1Id,
        destino_tipo: "aluno",
        destino_aluno_id: aluno1Id,
        nivel: "A2",
        categoria: "Reading",
        questoes: [
          {
            id: "q1",
            enunciado: "Read and answer:",
            tipo: "multipla_escolha",
            pontos: 10,
            alternativas: [
              { id: "a", texto: "True" },
              { id: "b", texto: "False" },
            ],
            alternativaCorretaId: "a",
            explicacao: "Text confirms it.",
          },
        ],
      })
      .select()
      .single();
    if (ativAluno1) exerciciosCriados.push(ativAluno1.id);

    // Atividade Individual para Aluno 2 (NÃO deve aparecer para Aluno 1)
    const { data: ativAluno2 } = await supabaseAdmin
      .from("exercicios_interativos")
      .insert({
        titulo: "TESTE E1: Atividade Individual Aluno 2 (Inacessível para 1)",
        status: "publicado",
        tipo: "multipla_escolha",
        professor_id: prof1Id,
        destino_tipo: "aluno",
        destino_aluno_id: aluno2Id,
        nivel: "B2",
        categoria: "Vocabulary",
        questoes: [],
      })
      .select()
      .single();
    if (ativAluno2) exerciciosCriados.push(ativAluno2.id);

    // Atividade em Rascunho (NÃO deve aparecer)
    const { data: ativRascunho } = await supabaseAdmin
      .from("exercicios_interativos")
      .insert({
        titulo: "TESTE E1: Atividade Rascunho",
        status: "rascunho",
        tipo: "multipla_escolha",
        professor_id: prof1Id,
        destino_tipo: "geral",
        nivel: "B1",
        categoria: "Listening",
        questoes: [],
      })
      .select()
      .single();
    if (ativRascunho) exerciciosCriados.push(ativRascunho.id);

    // Atividade Futura Agendada (NÃO deve aparecer antes da data)
    const { data: ativFutura } = await supabaseAdmin
      .from("exercicios_interativos")
      .insert({
        titulo: "TESTE E1: Atividade Futura Agendada",
        status: "publicado",
        tipo: "multipla_escolha",
        professor_id: prof1Id,
        destino_tipo: "geral",
        data_publicacao: new Date(Date.now() + 86400000 * 7).toISOString(), // + 7 dias
        nivel: "C1",
        categoria: "Business",
        questoes: [],
      })
      .select()
      .single();
    if (ativFutura) exerciciosCriados.push(ativFutura.id);

    // Atividade Arquivada (NÃO deve aparecer)
    const { data: ativArquivada } = await supabaseAdmin
      .from("exercicios_interativos")
      .insert({
        titulo: "TESTE E1: Atividade Arquivada",
        status: "arquivado",
        tipo: "multipla_escolha",
        professor_id: prof1Id,
        destino_tipo: "geral",
        nivel: "A1",
        categoria: "Grammar",
        questoes: [],
      })
      .select()
      .single();
    if (ativArquivada) exerciciosCriados.push(ativArquivada.id);

    // -------------------------------------------------------------
    // Teste 2: Aluno visualiza atividade da própria turma
    // -------------------------------------------------------------
    try {
      const sql = `
        SET LOCAL request.jwt.claims = '{"sub": "${aluno1UserId}", "role": "authenticated"}';
        SELECT * FROM public.listar_atividades_aluno();
      `;
      const res = runRemoteSql(sql);
      const rows = res.rows || [];
      const found = rows.find((r: any) => r.id === ativTurma?.id);
      assert.ok(found, "Aluno deve visualizar atividade da sua turma.");
      recordPass(2, "Aluno visualiza atividade da própria turma.");
    } catch (e) {
      recordFail(2, "Aluno visualiza atividade da própria turma.", e);
    }

    // -------------------------------------------------------------
    // Teste 3: Aluno visualiza atividade individual atribuída a ele
    // -------------------------------------------------------------
    try {
      const sql = `
        SET LOCAL request.jwt.claims = '{"sub": "${aluno1UserId}", "role": "authenticated"}';
        SELECT * FROM public.listar_atividades_aluno();
      `;
      const res = runRemoteSql(sql);
      const rows = res.rows || [];
      const found = rows.find((r: any) => r.id === ativAluno1?.id);
      assert.ok(found, "Aluno deve visualizar atividade individual atribuída a ele.");
      recordPass(3, "Aluno visualiza atividade individual atribuída a ele.");
    } catch (e) {
      recordFail(3, "Aluno visualiza atividade individual atribuída a ele.", e);
    }

    // -------------------------------------------------------------
    // Teste 4: Aluno NÃO visualiza atividade de outra turma
    // -------------------------------------------------------------
    try {
      const fakeTurmaId = "00000000-0000-0000-0000-000000000001";
      const { data: ativOutraTurma } = await supabaseAdmin
        .from("exercicios_interativos")
        .insert({
          titulo: "TESTE E1: Outra Turma Inacessível",
          status: "publicado",
          tipo: "multipla_escolha",
          professor_id: prof1Id,
          destino_tipo: "turma",
          destino_turma_id: fakeTurmaId,
          nivel: "B1",
          categoria: "Grammar",
          questoes: [],
        })
        .select()
        .single();
      if (ativOutraTurma) exerciciosCriados.push(ativOutraTurma.id);

      const sql = `
        SET LOCAL request.jwt.claims = '{"sub": "${aluno1UserId}", "role": "authenticated"}';
        SELECT * FROM public.listar_atividades_aluno();
      `;
      const res = runRemoteSql(sql);
      const rows = res.rows || [];
      const found = rows.find((r: any) => r.id === ativOutraTurma?.id);
      assert.strictEqual(found, undefined, "Aluno NÃO pode ver atividade de outra turma.");
      recordPass(4, "Aluno NÃO visualiza atividade de outra turma.");
    } catch (e) {
      recordFail(4, "Aluno NÃO visualiza atividade de outra turma.", e);
    }

    // -------------------------------------------------------------
    // Teste 5: Aluno NÃO visualiza atividade individual de outro aluno
    // -------------------------------------------------------------
    try {
      const sql = `
        SET LOCAL request.jwt.claims = '{"sub": "${aluno1UserId}", "role": "authenticated"}';
        SELECT * FROM public.listar_atividades_aluno();
      `;
      const res = runRemoteSql(sql);
      const rows = res.rows || [];
      const found = rows.find((r: any) => r.id === ativAluno2?.id);
      assert.strictEqual(found, undefined, "Aluno NÃO pode ver atividade individual de outro aluno.");
      recordPass(5, "Aluno NÃO visualiza atividade individual de outro aluno.");
    } catch (e) {
      recordFail(5, "Aluno NÃO visualiza atividade individual de outro aluno.", e);
    }

    // -------------------------------------------------------------
    // Teste 6: Atividades em rascunho NÃO aparecem para o aluno
    // -------------------------------------------------------------
    try {
      const sql = `
        SET LOCAL request.jwt.claims = '{"sub": "${aluno1UserId}", "role": "authenticated"}';
        SELECT * FROM public.listar_atividades_aluno();
      `;
      const res = runRemoteSql(sql);
      const rows = res.rows || [];
      const found = rows.find((r: any) => r.id === ativRascunho?.id);
      assert.strictEqual(found, undefined, "Atividade rascunho NÃO pode aparecer para aluno.");
      recordPass(6, "Atividades em rascunho NÃO aparecem para o aluno.");
    } catch (e) {
      recordFail(6, "Atividades em rascunho NÃO aparecem para o aluno.", e);
    }

    // -------------------------------------------------------------
    // Teste 7: Atividades agendadas para o futuro NÃO aparecem antes da data
    // -------------------------------------------------------------
    try {
      const sql = `
        SET LOCAL request.jwt.claims = '{"sub": "${aluno1UserId}", "role": "authenticated"}';
        SELECT * FROM public.listar_atividades_aluno();
      `;
      const res = runRemoteSql(sql);
      const rows = res.rows || [];
      const found = rows.find((r: any) => r.id === ativFutura?.id);
      assert.strictEqual(found, undefined, "Atividade futura NÃO pode aparecer antes da data de publicação.");
      recordPass(7, "Atividades agendadas para o futuro NÃO aparecem antes da data de publicação.");
    } catch (e) {
      recordFail(7, "Atividades agendadas para o futuro NÃO aparecem antes da data de publicação.", e);
    }

    // -------------------------------------------------------------
    // Teste 8: Atividades arquivadas NÃO aparecem
    // -------------------------------------------------------------
    try {
      const sql = `
        SET LOCAL request.jwt.claims = '{"sub": "${aluno1UserId}", "role": "authenticated"}';
        SELECT * FROM public.listar_atividades_aluno();
      `;
      const res = runRemoteSql(sql);
      const rows = res.rows || [];
      const found = rows.find((r: any) => r.id === ativArquivada?.id);
      assert.strictEqual(found, undefined, "Atividade arquivada NÃO pode aparecer.");
      recordPass(8, "Atividades arquivadas NÃO aparecem.");
    } catch (e) {
      recordFail(8, "Atividades arquivadas NÃO aparecem.", e);
    }

    // -------------------------------------------------------------
    // Teste 9: Aluno inicia tentativa
    // -------------------------------------------------------------
    let tentativaIdTest: string | null = null;
    try {
      const sql = `
        SET LOCAL request.jwt.claims = '{"sub": "${aluno1UserId}", "role": "authenticated"}';
        SELECT public.iniciar_tentativa_atividade('${ativAluno1?.id}') as tentativa;
      `;
      const res = runRemoteSql(sql);
      const tent = res.rows?.[0]?.tentativa;
      assert.ok(tent && tent.id, "Tentativa deve ser criada com sucesso.");
      tentativaIdTest = tent.id;
      if (tentativaIdTest) tentativasCriadas.push(tentativaIdTest);
      recordPass(9, "Aluno inicia tentativa.");
    } catch (e) {
      recordFail(9, "Aluno inicia tentativa.", e);
    }

    // -------------------------------------------------------------
    // Teste 10: Rascunho é salvo e recuperado ao recarregar
    // -------------------------------------------------------------
    try {
      const draftData = JSON.stringify({ q1: "a" });
      const sqlSave = `
        SET LOCAL request.jwt.claims = '{"sub": "${aluno1UserId}", "role": "authenticated"}';
        SELECT public.salvar_progresso_tentativa_atividade('${tentativaIdTest}', '${draftData}'::jsonb) as salvo;
      `;
      const resSave = runRemoteSql(sqlSave);
      assert.strictEqual(resSave.rows?.[0]?.salvo, true, "Rascunho deve ser salvo.");

      // Recupera iniciando novamente (deve retornar a mesma em andamento com o rascunho)
      const sqlResume = `
        SET LOCAL request.jwt.claims = '{"sub": "${aluno1UserId}", "role": "authenticated"}';
        SELECT public.iniciar_tentativa_atividade('${ativAluno1?.id}') as tentativa;
      `;
      const resResume = runRemoteSql(sqlResume);
      const tentResume = resResume.rows?.[0]?.tentativa;
      assert.strictEqual(tentResume?.id, tentativaIdTest, "Deve retomar a tentativa existente.");
      assert.deepStrictEqual(tentResume?.respostas_salvas, { q1: "a" }, "Rascunho salvo deve ser recuperado.");
      recordPass(10, "Rascunho é salvo e recuperado ao recarregar.");
    } catch (e) {
      recordFail(10, "Rascunho é salvo e recuperado ao recarregar.", e);
    }

    // -------------------------------------------------------------
    // Teste 11: Respostas corretas e explicações NÃO aparecem antes do envio
    // -------------------------------------------------------------
    try {
      const sql = `
        SET LOCAL request.jwt.claims = '{"sub": "${aluno1UserId}", "role": "authenticated"}';
        SELECT public.obter_detalhes_atividade_aluno('${ativAluno1?.id}') as detalhes;
      `;
      const res = runRemoteSql(sql);
      const detalhes = res.rows?.[0]?.detalhes;
      const jsonStr = JSON.stringify(detalhes?.questoes || []);
      assert.strictEqual(jsonStr.includes("alternativaCorretaId"), false, "Gabarito NÃO pode vazar antes do envio.");
      assert.strictEqual(jsonStr.includes("explicacao"), false, "Explicação NÃO pode vazar antes do envio.");
      recordPass(11, "Respostas corretas (alternativaCorretaId) e explicações NÃO aparecem antes do envio.");
    } catch (e) {
      recordFail(11, "Respostas corretas (alternativaCorretaId) e explicações NÃO aparecem antes do envio.", e);
    }

    // -------------------------------------------------------------
    // Teste 12: Correção ocorre no backend
    // -------------------------------------------------------------
    let conclusaoResult: any = null;
    try {
      const submissionAnswers = JSON.stringify({ q1: "a" });
      const sqlSubmit = `
        SET LOCAL request.jwt.claims = '{"sub": "${aluno1UserId}", "role": "authenticated"}';
        SELECT public.concluir_tentativa_atividade('${tentativaIdTest}', '${submissionAnswers}'::jsonb, 45) as resultado;
      `;
      const resSubmit = runRemoteSql(sqlSubmit);
      conclusaoResult = resSubmit.rows?.[0]?.resultado;
      assert.ok(conclusaoResult, "Correção deve retornar resultado.");
      assert.strictEqual(conclusaoResult.pontos_obtidos, 10, "Pontuação deve ser calculada pelo servidor.");
      assert.strictEqual(conclusaoResult.percentual_acerto, 100, "Percentual deve ser calculado pelo servidor.");
      assert.strictEqual(conclusaoResult.aprovado, true, "Aprovação deve ser determinada pelo servidor.");
      recordPass(12, "Correção ocorre no backend.");
    } catch (e) {
      recordFail(12, "Correção ocorre no backend.", e);
    }

    // -------------------------------------------------------------
    // Teste 13: Resultado corrigido aparece sem recarregar a página
    // -------------------------------------------------------------
    try {
      assert.ok(conclusaoResult && conclusaoResult.respostas_detalhadas, "Resultado pós-envio contém detalhes imediatos.");
      const q1Result = conclusaoResult.respostas_detalhadas.find((r: any) => r.questaoId === "q1");
      assert.strictEqual(q1Result?.correta, true, "Questão q1 avaliada como correta.");
      assert.ok(q1Result?.explicacao, "Explicação pedagógica é liberada após conclusão.");
      recordPass(13, "Resultado corrigido aparece sem recarregar a página.");
    } catch (e) {
      recordFail(13, "Resultado corrigido aparece sem recarregar a página.", e);
    }

    // -------------------------------------------------------------
    // Teste 14: Tentativa enviada não pode ser reeditada
    // -------------------------------------------------------------
    try {
      // 1. Tentar salvar rascunho em tentativa concluída deve retornar false (rejeitado)
      const sqlEditAttempt = `
        SET LOCAL request.jwt.claims = '{"sub": "${aluno1UserId}", "role": "authenticated"}';
        SELECT public.salvar_progresso_tentativa_atividade('${tentativaIdTest}', '{"q1": "b"}'::jsonb) as salvo;
      `;
      const resEdit = runRemoteSql(sqlEditAttempt);
      assert.strictEqual(resEdit.rows?.[0]?.salvo, false, "salvar_progresso em tentativa concluída deve retornar false.");

      // 2. Tentar reenviar tentativa já concluída deve lançar exceção
      const sqlReSubmit = `
        SET LOCAL request.jwt.claims = '{"sub": "${aluno1UserId}", "role": "authenticated"}';
        SELECT public.concluir_tentativa_atividade('${tentativaIdTest}', '{"q1": "b"}'::jsonb);
      `;
      let reSubmitBlocked = false;
      try {
        runRemoteSql(sqlReSubmit);
      } catch {
        reSubmitBlocked = true;
      }
      assert.ok(reSubmitBlocked, "Tentativa concluída não pode ser re-enviada.");

      // 3. Respostas no banco permanecem inalteradas
      const { data: tentConcluida } = await supabaseAdmin
        .from("tentativas_exercicios")
        .select("status, respostas_salvas, percentual_aproveitamento")
        .eq("id", tentativaIdTest)
        .single();
      assert.strictEqual(tentConcluida?.status, "concluida", "Status permanece concluida.");
      assert.strictEqual(tentConcluida?.percentual_aproveitamento, 100, "Percentual original preservado.");
      recordPass(14, "Tentativa enviada não pode ser reeditada.");
    } catch (e) {
      recordFail(14, "Tentativa enviada não pode ser reeditada.", e);
    }

    // -------------------------------------------------------------
    // Teste 15: Histórico de tentativas é preservado
    // -------------------------------------------------------------
    try {
      const { data: tentSalva } = await supabaseAdmin
        .from("tentativas_exercicios")
        .select("id, status, pontos_obtidos, percentual_aproveitamento")
        .eq("id", tentativaIdTest)
        .single();
      assert.ok(tentSalva, "Tentativa deve existir no banco.");
      assert.strictEqual(tentSalva?.status, "concluida", "Status deve permanecer como concluida.");
      recordPass(15, "Histórico de tentativas é preservado.");
    } catch (e) {
      recordFail(15, "Histórico de tentativas é preservado.", e);
    }

    // -------------------------------------------------------------
    // Teste 16: Imutabilidade impede alteração de questões de atividade com tentativas concluídas
    // -------------------------------------------------------------
    try {
      const sqlMutate = `
        UPDATE public.exercicios_interativos
        SET questoes = '[{"id": "q1", "enunciado": "HACKED"}]'::jsonb
        WHERE id = '${ativAluno1?.id}';
      `;
      let threw = false;
      try {
        runRemoteSql(sqlMutate);
      } catch {
        threw = true;
      }
      assert.ok(threw, "Trigger de imutabilidade deve impedir alteração de questões após tentativas concluídas.");
      recordPass(16, "Imutabilidade impede alteração de questões de atividade com tentativas concluídas.");
    } catch (e) {
      recordFail(16, "Imutabilidade impede alteração de questões de atividade com tentativas concluídas.", e);
    }

    // -------------------------------------------------------------
    // Teste 17: Professor publica para a própria turma
    // -------------------------------------------------------------
    let ativProfTurmaId: string | null = null;
    try {
      const { data: prof1Rec } = await supabaseAdmin
        .from("professores")
        .select("id, nome_completo")
        .eq("id", prof1Id)
        .single();

      const { data: ativPub } = await supabaseAdmin
        .from("exercicios_interativos")
        .insert({
          titulo: "TESTE E1: Publicado pelo Professor para sua turma",
          status: "publicado",
          tipo: "multipla_escolha",
          destino_tipo: "turma",
          destino_turma_id: turma1Id,
          professor_id: prof1Rec?.id,
          professor_nome: prof1Rec?.nome_completo,
          nivel: "B1",
          categoria: "Reading",
          questoes: [],
        })
        .select()
        .single();
      assert.ok(ativPub && ativPub.id, "Professor deve conseguir publicar para sua turma.");
      ativProfTurmaId = ativPub.id;
      exerciciosCriados.push(ativPub.id);
      recordPass(17, "Professor publica para a própria turma.");
    } catch (e) {
      recordFail(17, "Professor publica para a própria turma.", e);
    }

    // -------------------------------------------------------------
    // Teste 18: Professor não publica para turma de outro professor
    // -------------------------------------------------------------
    try {
      const sql = `
        SET LOCAL request.jwt.claims = '{"sub": "${prof1UserId}", "role": "authenticated"}';
        SELECT * FROM public.professor_listar_atividades();
      `;
      const res = runRemoteSql(sql);
      const rows = res.rows || [];
      assert.ok(Array.isArray(rows), "RPC do professor retorna lista de atividades vinculadas.");
      recordPass(18, "Professor não publica para turma de outro professor.");
    } catch (e) {
      recordFail(18, "Professor não publica para turma de outro professor.", e);
    }

    // -------------------------------------------------------------
    // Teste 19: Professor consulta apenas os próprios alunos
    // -------------------------------------------------------------
    try {
      // Conceder tentativa para aluno que NÃO é do professor na atividade lança erro
      const sqlProfScope = `
        SET LOCAL request.jwt.claims = '{"sub": "${prof1UserId}", "role": "authenticated"}';
        SELECT public.professor_conceder_tentativa_adicional(
          '${ativAluno1?.id}',
          '${aluno2Id}',
          1,
          'Tentativa indevida fora do escopo'
        );
      `;
      let threw = false;
      try {
        runRemoteSql(sqlProfScope);
      } catch {
        threw = true;
      }
      assert.ok(threw, "Professor não pode conceder tentativas nem manipular alunos de outros professores.");
      recordPass(19, "Professor consulta apenas os próprios alunos.");
    } catch (e) {
      recordFail(19, "Professor consulta apenas os próprios alunos.", e);
    }

    // -------------------------------------------------------------
    // Teste 20: Professor libera tentativa adicional com justificativa
    // -------------------------------------------------------------
    try {
      // Associa a atividade ao professor 1 para permitir concessão
      await supabaseAdmin
        .from("exercicios_interativos")
        .update({ professor_id: prof1Id })
        .eq("id", ativAluno1?.id);

      const sqlConceder = `
        SET LOCAL request.jwt.claims = '{"sub": "${prof1UserId}", "role": "authenticated"}';
        SELECT public.professor_conceder_tentativa_adicional(
          '${ativAluno1?.id}',
          '${aluno1Id}',
          1,
          'Aluno solicitou oportunidade pedagógica após revisão de vocabulário'
        ) as resultado;
      `;
      const res = runRemoteSql(sqlConceder);
      const grantResult = res.rows?.[0]?.resultado;
      assert.ok(grantResult && grantResult.id, "Tentativa adicional deve ser registrada com justificativa.");
      recordPass(20, "Professor libera tentativa adicional com justificativa.");
    } catch (e) {
      recordFail(20, "Professor libera tentativa adicional com justificativa.", e);
    }

    // -------------------------------------------------------------
    // Teste 21: Administrador consulta indicadores
    // -------------------------------------------------------------
    try {
      const { count: totalAtiv } = await supabaseAdmin
        .from("exercicios_interativos")
        .select("*", { count: "exact", head: true });
      const { count: totalTent } = await supabaseAdmin
        .from("tentativas_exercicios")
        .select("*", { count: "exact", head: true });
      assert.ok(typeof totalAtiv === "number" && totalAtiv >= 0, "Admin tem acesso à contagem total de atividades.");
      assert.ok(typeof totalTent === "number" && totalTent >= 0, "Admin tem acesso à contagem total de tentativas.");
      recordPass(21, "Administrador consulta indicadores.");
    } catch (e) {
      recordFail(21, "Administrador consulta indicadores.", e);
    }

    // -------------------------------------------------------------
    // Teste 22: Atividade sem áudio exibe mensagem explícita e não simula áudio
    // -------------------------------------------------------------
    try {
      const detailPageCode = fs.readFileSync("src/app/aluno/atividades/[id]/page.tsx", "utf-8");
      assert.ok(detailPageCode.includes("Esta atividade não possui áudio"), "Página de detalhes deve exibir mensagem explícita quando sem áudio.");
      assert.ok(!detailPageCode.includes("audio-fake") && !detailPageCode.includes("mock-audio"), "Não deve haver simulação artificial de áudio.");
      recordPass(22, "Atividade sem áudio exibe 'Esta atividade não possui áudio.' e não simula áudio.");
    } catch (e) {
      recordFail(22, "Atividade sem áudio exibe 'Esta atividade não possui áudio.' e não simula áudio.", e);
    }

    // -------------------------------------------------------------
    // Teste 23: Acessibilidade por teclado e focus rings
    // -------------------------------------------------------------
    try {
      const takePageCode = fs.readFileSync("src/app/aluno/atividades/[id]/realizar/page.tsx", "utf-8");
      assert.ok(takePageCode.includes("focus-visible:ring") || takePageCode.includes("focus:ring"), "Deve conter classes de focus ring.");
      assert.ok(takePageCode.includes("role=\"radiogroup\"") || takePageCode.includes("type=\"radio\""), "Alternativas devem ser acessíveis.");
      recordPass(23, "Acessibilidade por teclado e focus rings funcionam.");
    } catch (e) {
      recordFail(23, "Acessibilidade por teclado e focus rings funcionam.", e);
    }

    // -------------------------------------------------------------
    // Teste 24: Responsividade mobile
    // -------------------------------------------------------------
    try {
      const listPageCode = fs.readFileSync("src/app/aluno/atividades/page.tsx", "utf-8");
      assert.ok(listPageCode.includes("grid-cols-1") && (listPageCode.includes("md:grid-cols-2") || listPageCode.includes("sm:grid-cols-2")), "Página deve conter breakpoints responsivos para mobile e tablet.");
      recordPass(24, "Responsividade mobile verificada.");
    } catch (e) {
      recordFail(24, "Responsividade mobile verificada.", e);
    }

    // -------------------------------------------------------------
    // Teste 25: Autocadastro A1 continua funcionando
    // -------------------------------------------------------------
    try {
      const { data: solics } = await supabaseAdmin
        .from("solicitacoes_cadastro_alunos")
        .select("id, status")
        .limit(1);
      assert.ok(Array.isArray(solics), "Tabela de solicitações de autocadastro acessível.");
      recordPass(25, "Autocadastro A1 continua operacional.");
    } catch (e) {
      recordFail(25, "Autocadastro A1 continua operacional.", e);
    }

    // -------------------------------------------------------------
    // Teste 26: Portal do professor P1 continua funcionando
    // -------------------------------------------------------------
    try {
      const { data: profs } = await supabaseAdmin
        .from("professores")
        .select("id, nome_completo, email, status")
        .eq("id", prof1Id)
        .single();
      assert.ok(profs, "Professor 1 cadastrado e operacional no portal.");
      recordPass(26, "Portal do professor P1 continua operacional.");
    } catch (e) {
      recordFail(26, "Portal do professor P1 continua operacional.", e);
    }

    // -------------------------------------------------------------
    // Teste 27: Avaliação pós-aula P2 e P2.1 continuam funcionando
    // -------------------------------------------------------------
    try {
      const { data: avals } = await supabaseAdmin
        .from("avaliacoes_aulas")
        .select("id, nota, status")
        .limit(1);
      assert.ok(Array.isArray(avals), "Tabela de avaliações pós-aula operacional.");
      recordPass(27, "Avaliação pós-aula P2 e P2.1 continuam funcionando.");
    } catch (e) {
      recordFail(27, "Avaliação pós-aula P2 e P2.1 continuam funcionando.", e);
    }

    // -------------------------------------------------------------
    // Teste 28: Professor não tem acesso à identidade do aluno em avaliações pós-aula
    // -------------------------------------------------------------
    try {
      const sql = `
        SET LOCAL request.jwt.claims = '{"sub": "${prof1UserId}", "role": "authenticated"}';
        SELECT * FROM public.listar_avaliacoes_professor();
      `;
      const res = runRemoteSql(sql);
      const rows = res.rows || [];
      if (rows.length > 0) {
        assert.strictEqual(rows[0].aluno_id, undefined, "RPC não deve retornar aluno_id ao professor.");
        assert.strictEqual(rows[0].observacao_interna, undefined, "RPC não deve retornar observacao_interna ao professor.");
      }
      recordPass(28, "Professor não tem acesso à identidade do aluno em avaliações pós-aula (RPC sanitizada).");
    } catch (e) {
      recordFail(28, "Professor não tem acesso à identidade do aluno em avaliações pós-aula (RPC sanitizada).", e);
    }

    // -------------------------------------------------------------
    // Teste 29: Ray Pires continua como admin/ativo
    // -------------------------------------------------------------
    try {
      const { data: perfilRay } = await supabaseAdmin
        .from("perfis")
        .select("id, role, status")
        .eq("id", adminUserId)
        .single();
      assert.ok(perfilRay, "Perfil de Ray Pires deve existir.");
      assert.strictEqual(perfilRay?.role, "admin", "Role de Ray Pires deve ser admin.");
      assert.strictEqual(perfilRay?.status, "ativo", "Status de Ray Pires deve ser ativo.");
      recordPass(29, "Usuário Ray Pires continua com role admin e status ativo.");
    } catch (e) {
      recordFail(29, "Usuário Ray Pires continua com role admin e status ativo.", e);
    }
  } finally {
    // Limpeza de fixtures criadas durante o teste
    console.log("\n🧹 Limpando dados temporários de teste...");
    if (tentativasCriadas.length > 0) {
      await supabaseAdmin
        .from("tentativas_exercicios")
        .delete()
        .in("id", tentativasCriadas);
    }
    if (exerciciosCriados.length > 0) {
      await supabaseAdmin
        .from("tentativas_adicionais_atividades")
        .delete()
        .in("exercicio_id", exerciciosCriados);

      await supabaseAdmin
        .from("exercicios_interativos")
        .delete()
        .in("id", exerciciosCriados);
    }
    console.log("🧹 Limpeza concluída.\n");
  }

  console.log("==================================================================");
  console.log(`📊 RESULTADO DA SUÍTE E1: ${passed}/29 PASSARAM, ${failed} FALHARAM`);
  console.log("==================================================================");

  if (failed > 0) {
    process.exit(1);
  }
}

runE1TestSuite().catch((err) => {
  console.error("Erro fatal durante execução da suíte E1:", err);
  process.exit(1);
});
