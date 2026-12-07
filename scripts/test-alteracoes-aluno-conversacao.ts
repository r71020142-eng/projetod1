import assert from "node:assert";
import crypto from "node:crypto";
import fs from "node:fs";
import { NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import {
  IDIOMAS_DESEJADOS_SUPORTADOS,
  calculateAgeFromBirthDate,
  getTodayIsoLocal,
  mergeSobreAlunoIntoBiografia,
  normalizeIdiomaDesejado,
  validateBirthDate,
} from "../src/lib/student/studentProfileUtils";
import { computeClassAlertWindowState } from "../src/lib/aluno/classAlertWindow";
import { parseAndValidateCSV, validateCartaoInput } from "../src/data/validators";
import {
  FATOR_FACILIDADE_MINIMO,
  FATOR_FACILIDADE_PADRAO,
  inicializarProgressoCartao,
  processarRespostaSRS,
} from "../src/data/srsAlgorithm";
import {
  CONVERSACAO_CENARIOS,
  getConversacaoCenarioById,
} from "../src/data/conversacaoCenarios";
import { POST as cadastroPost } from "../src/app/api/auth/cadastro/route";

try {
  process.loadEnvFile(".env.local");
} catch {
  // Env already loaded
}

(process.env as Record<string, string | undefined>).NODE_ENV = "test";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;

if (!supabaseUrl || !secretKey) {
  console.error("NEXT_PUBLIC_SUPABASE_URL ou SUPABASE_SECRET_KEY ausente.");
  process.exit(1);
}

if (!globalThis.WebSocket) {
  (globalThis as unknown as { WebSocket: unknown }).WebSocket = class {};
}

const supabaseAdmin = createClient(supabaseUrl, secretKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function main() {
  console.log("==========================================================================");
  console.log("🧪 TESTES AUTOMATIZADOS — ALTERAÇÕES ALUNO + AVISO 10MIN + FLASHCARDS + CONVERSAÇÃO");
  console.log("==========================================================================\n");

  let passed = 0;
  let failed = 0;

  const createdAuthUserIds: string[] = [];
  const createdSolicitacaoIds: string[] = [];
  const createdAlunoIds: string[] = [];
  const createdBaralhoIds: string[] = [];
  const createdCartaoIds: string[] = [];

  function pass(name: string) {
    passed++;
    console.log(`✅ [PASS ${passed}] ${name}`);
  }

  function fail(name: string, err: unknown) {
    failed++;
    console.error(`❌ [FAIL] ${name}:`, err instanceof Error ? err.message : err);
  }

  try {
    // 1. Validação de data de nascimento
    try {
      const emptyReq = validateBirthDate("", { required: true });
      assert.strictEqual(emptyReq.valid, false);
      assert.ok(emptyReq.error?.includes("Informe a data de nascimento"));

      const emptyOpt = validateBirthDate("", { required: false });
      assert.strictEqual(emptyOpt.valid, true);
      assert.strictEqual(emptyOpt.normalized, null);

      const badFormat = validateBirthDate("15/03/2000", { required: true });
      assert.strictEqual(badFormat.valid, false);

      const impossibleCal = validateBirthDate("2020-02-30", { required: true });
      assert.strictEqual(impossibleCal.valid, false);

      const futureYear = `${new Date().getFullYear() + 1}-05-10`;
      const futureRes = validateBirthDate(futureYear, { required: true });
      assert.strictEqual(futureRes.valid, false);
      assert.ok(futureRes.error?.includes("futura"));

      const validRes = validateBirthDate("2001-08-21", { required: true });
      assert.strictEqual(validRes.valid, true);
      assert.strictEqual(validRes.normalized, "2001-08-21");

      // Sem idade mínima inventada (criança recém-nascida válida, não futura)
      const recentChild = validateBirthDate(getTodayIsoLocal(), { required: true });
      assert.strictEqual(recentChild.valid, true);

      const idade = calculateAgeFromBirthDate("2000-01-10");
      assert.ok(typeof idade === "number" && idade >= 25);

      pass("1. Validação de data de nascimento (obrigatória no novo cadastro, formato, não futura, sem idade mínima artificial, opcional em legado)");
    } catch (err) {
      fail("1. Validação de data de nascimento", err);
    }

    // 2. Merge seguro sobre_aluno -> biografia + Idioma desejado
    try {
      assert.strictEqual(
        mergeSobreAlunoIntoBiografia("Texto antigo sobre", ""),
        "Texto antigo sobre"
      );
      assert.strictEqual(
        mergeSobreAlunoIntoBiografia("Minha bio", "Minha bio"),
        "Minha bio"
      );
      const mergedBoth = mergeSobreAlunoIntoBiografia("Texto extra antigo", "Bio atual");
      assert.ok(mergedBoth.includes("Bio atual") && mergedBoth.includes("Texto extra antigo"));

      // Sem duplicar quando sobre_aluno já está contido na bio
      assert.strictEqual(
        mergeSobreAlunoIntoBiografia("Texto extra antigo", "Bio atual\n\nTexto extra antigo"),
        "Bio atual\n\nTexto extra antigo"
      );

      assert.ok(IDIOMAS_DESEJADOS_SUPORTADOS.includes("Inglês"));
      assert.deepStrictEqual(normalizeIdiomaDesejado("Inglês"), {
        valid: true,
        normalized: "Inglês",
      });
      assert.deepStrictEqual(normalizeIdiomaDesejado(""), {
        valid: true,
        normalized: null,
      });
      assert.strictEqual(normalizeIdiomaDesejado("Klingon").valid, false);

      pass("2. Preservação de sobre_aluno -> biografia sem perda/duplicação + idiomas suportados pelo sistema");
    } catch (err) {
      fail("2. Merge biografia + idioma", err);
    }

    // 3. Janela do aviso de 10 minutos
    try {
      const baseNow = new Date("2026-12-07T15:00:00.000Z").getTime();

      // 11 min antes -> NÃO visível
      const before10 = computeClassAlertWindowState(
        new Date(baseNow + 11 * 60 * 1000).toISOString(),
        baseNow
      );
      assert.strictEqual(before10.isWithinTenMinutes, false);

      // Exatamente 10 min antes -> visível
      const at10 = computeClassAlertWindowState(
        new Date(baseNow + 10 * 60 * 1000).toISOString(),
        baseNow
      );
      assert.strictEqual(at10.isWithinTenMinutes, true);
      assert.strictEqual(at10.minutosRestantes, 10);
      assert.strictEqual(at10.countdownLabel, "Sua aula começa em 10 minutos");

      // 45s antes -> visível "< 1 minuto"
      const under1 = computeClassAlertWindowState(
        new Date(baseNow + 45 * 1000).toISOString(),
        baseNow
      );
      assert.strictEqual(under1.isWithinTenMinutes, true);
      assert.strictEqual(under1.countdownLabel, "Sua aula começa em menos de 1 minuto");

      // No exato início (diff=0) e após iniciar (diff<0) -> NÃO visível
      const atStart = computeClassAlertWindowState(new Date(baseNow).toISOString(), baseNow);
      const afterStart = computeClassAlertWindowState(
        new Date(baseNow - 60 * 1000).toISOString(),
        baseNow
      );
      assert.strictEqual(atStart.isWithinTenMinutes, false);
      assert.strictEqual(afterStart.isWithinTenMinutes, false);

      pass("3. Janela exata do aviso de aula em 10 minutos (oculta >10m, ativa <=10m e >0, oculta após iniciar)");
    } catch (err) {
      fail("3. Janela de aviso 10 minutos", err);
    }

    // 4. Flashcards: alternativas + gabarito único + CSV + legado + SRS inalterado
    try {
      // Cartão com alternativas e gabarito único válido
      const okMcq = validateCartaoInput({
        baralhoId: "baralho-teste",
        frente: "Boarding pass",
        verso: "Cartão de embarque",
        exemplo: "Please have your boarding pass ready at the gate.",
        alternativas: [
          "Cartão de embarque",
          "Esteira de bagagem",
          "Portão de desembarque",
        ],
        respostaCorreta: "Cartão de embarque",
      });
      assert.strictEqual(okMcq.isValid, true);

      // Rejeita se respostaCorreta não pertence às alternativas
      const invalidGab = validateCartaoInput({
        baralhoId: "baralho-teste",
        frente: "Check-in",
        verso: "Registro de entrada",
        alternativas: ["Registro", "Saída"],
        respostaCorreta: "Outra opção",
      });
      assert.strictEqual(invalidGab.isValid, false);

      // Rejeita alternativas duplicadas
      const dupOpt = validateCartaoInput({
        baralhoId: "baralho-teste",
        frente: "Gate",
        verso: "Portão",
        alternativas: ["Portão", "Portão"],
        respostaCorreta: "Portão",
      });
      assert.strictEqual(dupOpt.isValid, false);

      // Cartão legado SEM alternativas continua válido sem inventar campos
      const legacyCard = validateCartaoInput({
        baralhoId: "baralho-teste",
        frente: "Waiter",
        verso: "Garçom",
      });
      assert.strictEqual(legacyCard.isValid, true);

      // Importação CSV mista (1 cartão com alternativas + 1 cartão legado)
      const csvTextValid = [
        "frente,verso,exemplo,traducao,dica,pronuncia,tags,alternativas,resposta_correta",
        '"Bill","Conta","Could I get the bill, please?","Posso pegar a conta?","Restaurante","/bɪl/","restaurante","Conta|Cardápio|Gorjeta","Conta"',
        '"Luggage","Bagagem","Where can I leave my luggage?","Onde posso deixar minha bagagem?","","","viagem","",""',
      ].join("\n");
      const csvParsed = parseAndValidateCSV(csvTextValid);
      assert.strictEqual(csvParsed.totalInvalidos, 0, `CSV inválidos: ${csvParsed.totalInvalidos}`);
      assert.strictEqual(csvParsed.totalValidos, 2);
      assert.strictEqual(csvParsed.itens.length, 2);
      assert.deepStrictEqual(csvParsed.itens[0].alternativas, ["Conta", "Cardápio", "Gorjeta"]);
      assert.strictEqual(csvParsed.itens[0].respostaCorreta, "Conta");
      assert.strictEqual(csvParsed.itens[1].alternativas, undefined);

      // SRS inalterado (SM-2)
      const baseProg = inicializarProgressoCartao("aluno-t", "cartao-t", "baralho-t");
      assert.strictEqual(baseProg.fatorFacilidade, FATOR_FACILIDADE_PADRAO);
      const resBom = processarRespostaSRS(baseProg, "bom");
      assert.strictEqual(resBom.novoProgresso.totalRevisoes, 1);
      assert.strictEqual(resBom.novoProgresso.intervaloDias, 1);
      const resErrei = processarRespostaSRS(resBom.novoProgresso, "errei");
      assert.strictEqual(resErrei.novoProgresso.totalLapsos, 1);
      assert.strictEqual(resErrei.novoProgresso.intervaloDias, 0);
      assert.strictEqual(resErrei.reagendadoMinutos, 10);
      assert.ok(resErrei.novoProgresso.fatorFacilidade >= FATOR_FACILIDADE_MINIMO);

      pass("4. Flashcards (alternativas + resposta única + destaque/CSV + legado seguro + algoritmo SRS preservado)");
    } catch (err) {
      fail("4. Flashcards e SRS", err);
    }

    // 5. Módulo Conversação: 6 cenários completos do PDF, papéis, falas e vocabulário
    try {
      assert.strictEqual(CONVERSACAO_CENARIOS.length, 6, "Deve haver exatamente 6 cenários do PDF");
      const expectedIds = [
        "restaurante",
        "check-in-aeroporto",
        "detector-metais-raio-x",
        "comidas-bebidas-aviao",
        "check-in-hotel",
        "check-out-hotel",
      ];
      assert.deepStrictEqual(
        CONVERSACAO_CENARIOS.map((c) => c.id),
        expectedIds
      );
      for (const id of expectedIds) {
        const c = getConversacaoCenarioById(id);
        assert.ok(c, `Cenário ${id} deve existir`);
        assert.ok(c.situacao.length > 20, `${id}: situação deve existir`);
        assert.strictEqual(c.papeis.length, 2, `${id}: deve ter 2 papéis`);
        assert.ok(c.falas.length >= 6, `${id}: deve ter falas suficientes`);
        assert.ok(c.vocabulario.length >= 5, `${id}: deve ter vocabulário do PDF`);
      }

      // Garantir ausência de botões/textos antigos "Sobre você" nos forms do aluno
      const cadastroSource = fs.readFileSync("src/app/cadastro/page.tsx", "utf8");
      const formModalSource = fs.readFileSync("src/components/admin/AlunoFormModal.tsx", "utf8");
      assert.ok(!cadastroSource.includes("Sobre Você"), "Cadastro público não pode exibir 'Sobre Você'");
      assert.ok(!formModalSource.includes("Sobre o Aluno"), "Modal admin não pode exibir 'Sobre o Aluno'");

      pass("5. Módulo Conversação (6 cenários do PDF, papéis, vocabulário) + remoção de 'Sobre você' dos forms");
    } catch (err) {
      fail("5. Módulo Conversação e remoção de 'Sobre você'", err);
    }

    // 6. Integração real Supabase: rejeição sem DOB, rejeição futura, cadastro válido -> aprovação -> legado sem DOB
    try {
      const ts = Date.now();
      const emailSemDob = `e2e.semdob.${ts}@example.com`;
      const reqSemDob = new NextRequest("http://localhost:3000/api/auth/cadastro", {
        method: "POST",
        body: JSON.stringify({
          nomeCompleto: "Teste Sem Data",
          email: emailSemDob,
          ddi: "+55",
          telefone: "11900001111",
          senha: "Password@123",
          confirmacaoSenha: "Password@123",
          objetivoIngles: "Conversação em viagens",
          aceitouTermos: true,
        }),
      });
      const resSemDob = await cadastroPost(reqSemDob);
      assert.strictEqual(resSemDob.status, 400, "Cadastro sem data de nascimento deve retornar 400");

      const emailFutura = `e2e.futura.${ts}@example.com`;
      const reqFutura = new NextRequest("http://localhost:3000/api/auth/cadastro", {
        method: "POST",
        body: JSON.stringify({
          nomeCompleto: "Teste Data Futura",
          email: emailFutura,
          ddi: "+55",
          telefone: "11900001112",
          dataNascimento: `${new Date().getFullYear() + 2}-01-10`,
          senha: "Password@123",
          confirmacaoSenha: "Password@123",
          objetivoIngles: "Conversação em viagens",
          aceitouTermos: true,
        }),
      });
      const resFutura = await cadastroPost(reqFutura);
      assert.strictEqual(resFutura.status, 400, "Cadastro com data futura deve retornar 400");

      // Cadastro completo válido
      const emailOk = `e2e.cadastro.ok.${ts}@example.com`;
      const reqOk = new NextRequest("http://localhost:3000/api/auth/cadastro", {
        method: "POST",
        body: JSON.stringify({
          nomeCompleto: "Aluno Teste Validado E2E",
          email: emailOk,
          ddi: "+55",
          telefone: "11900001113",
          dataNascimento: "1998-06-15",
          idiomaDesejado: "Inglês",
          biografia: "Biografia real de teste E2E para verificação de fluxo.",
          objetivoIngles: "Aprender inglês para viagem internacional",
          profissao: "Engenheira",
          senha: "Password@123",
          confirmacaoSenha: "Password@123",
          aceitouTermos: true,
          aceitouWhatsapp: false,
        }),
      });
      const resOk = await cadastroPost(reqOk);
      if (resOk.status !== 201) {
        const bodyErr = await resOk.text();
        throw new Error(`Status ${resOk.status}: ${bodyErr}`);
      }

      const { data: solRow, error: solErr } = await supabaseAdmin
        .from("solicitacoes_cadastro_alunos")
        .select("*")
        .eq("email_normalizado", emailOk)
        .single();
      assert.ifError(solErr);
      assert.ok(solRow?.id);
      createdSolicitacaoIds.push(solRow.id);
      if (solRow.auth_user_id) createdAuthUserIds.push(solRow.auth_user_id);

      assert.strictEqual(solRow.data_nascimento, "1998-06-15");
      assert.strictEqual(solRow.idioma_desejado, "Inglês");
      assert.ok(solRow.biografia?.includes("Biografia real de teste E2E"));

      // Buscar um admin ativo para executar a RPC aprovar_solicitacao_cadastro
      const { data: adminPerfil } = await supabaseAdmin
        .from("perfis")
        .select("id")
        .eq("role", "admin")
        .eq("status", "ativo")
        .limit(1)
        .single();
      assert.ok(adminPerfil?.id, "Admin ativo necessário para aprovar solicitação");

      const { data: aprovacaoData, error: aprovErr } = await supabaseAdmin.rpc(
        "aprovar_solicitacao_cadastro",
        {
          p_solicitacao_id: solRow.id,
          p_analisado_por: adminPerfil.id,
        }
      );
      assert.ifError(aprovErr);
      const aprovJson = aprovacaoData as { sucesso?: boolean; aluno_id?: string };
      if (aprovJson.aluno_id) createdAlunoIds.push(aprovJson.aluno_id);
      assert.strictEqual(aprovJson.sucesso, true, "RPC de aprovação deve retornar sucesso=true");
      assert.ok(aprovJson.aluno_id);

      const { data: alunoAprovado } = await supabaseAdmin
        .from("alunos")
        .select("*")
        .eq("id", aprovJson.aluno_id)
        .single();
      assert.strictEqual(alunoAprovado?.data_nascimento, "1998-06-15");
      assert.strictEqual(alunoAprovado?.idioma_desejado, "Inglês");
      assert.ok(alunoAprovado?.biografia?.includes("Biografia real de teste E2E"));

      // Aluno legado SEM data_nascimento + sobre_aluno preenchido editável
      const legacyId = crypto.randomUUID();
      const { error: legInsErr } = await supabaseAdmin.from("alunos").insert({
        id: legacyId,
        nome_completo: "Aluno Legado Sem Data",
        email: `e2e.legado.${ts}@example.com`,
        telefone: "",
        objetivo: "Inglês geral",
        sobre_aluno: "Texto antigo do sobre_aluno",
        biografia: "",
        data_nascimento: null,
        nivel_operacional: "A1",
        status: "ativo",
      });
      assert.ifError(legInsErr);
      createdAlunoIds.push(legacyId);

      // Atualiza aluno legado mantendo data_nascimento NULL e migrando sobre_aluno -> biografia
      const mergedLegadoBio = mergeSobreAlunoIntoBiografia("", "Texto antigo do sobre_aluno");
      const { error: legUpdErr } = await supabaseAdmin
        .from("alunos")
        .update({
          biografia: mergedLegadoBio,
          idioma_desejado: "Espanhol",
        })
        .eq("id", legacyId);
      assert.ifError(legUpdErr);

      const { data: legRead } = await supabaseAdmin
        .from("alunos")
        .select("data_nascimento, biografia, sobre_aluno, idioma_desejado")
        .eq("id", legacyId)
        .single();
      assert.strictEqual(legRead?.data_nascimento, null);
      assert.strictEqual(legRead?.biografia, "Texto antigo do sobre_aluno");
      assert.strictEqual(legRead?.sobre_aluno, "Texto antigo do sobre_aluno");
      assert.strictEqual(legRead?.idioma_desejado, "Espanhol");

      // Flashcards no banco real: com alternativas + legado sem alternativas
      const { data: profRef } = await supabaseAdmin
        .from("professores")
        .select("id, nome_completo")
        .limit(1)
        .single();
      assert.ok(profRef?.id, "Professor existente necessário para criar baralho de teste");

      const baralhoId = crypto.randomUUID();
      const { error: barErr } = await supabaseAdmin.from("baralhos").insert({
        id: baralhoId,
        nome: "E2E Baralho Temporário",
        descricao: "Validação MCQ + legado",
        categoria: "Vocabulário",
        nivel_recomendado: "A1",
        professor_id: profRef.id,
        professor_nome: profRef.nome_completo,
        status: "publicado",
        destino_tipo: "geral",
      });
      assert.ifError(barErr);
      createdBaralhoIds.push(baralhoId);

      const cardMcqId = crypto.randomUUID();
      const cardLegId = crypto.randomUUID();
      const { error: cardInsErr } = await supabaseAdmin.from("cartoes").insert([
        {
          id: cardMcqId,
          baralho_id: baralhoId,
          frente: "Check-in",
          verso: "Registro no aeroporto ou hotel",
          exemplo: "Let's do the check-in online first.",
          alternativas: ["Registro", "Fazer compras", "Desembarcar"],
          resposta_correta: "Registro",
        },
        {
          id: cardLegId,
          baralho_id: baralhoId,
          frente: "Menu",
          verso: "Cardápio",
        },
      ]);
      assert.ifError(cardInsErr);
      createdCartaoIds.push(cardMcqId, cardLegId);

      // Deve falhar no DB constraint se resposta_correta não estiver nas alternativas
      const { error: badConstraintErr } = await supabaseAdmin.from("cartoes").insert({
        id: crypto.randomUUID(),
        baralho_id: baralhoId,
        frente: "Bad",
        verso: "Inválido",
        alternativas: ["A", "B"],
        resposta_correta: "C",
      });
      assert.ok(badConstraintErr, "Constraint chk_cartoes_alternativas_resposta_valida deve bloquear gabarito fora das alternativas");

      pass("6. Persistência real no Supabase (cadastro sem/com DOB, aprovação RPC, legado sem DOB, constraint flashcards)");
    } catch (err) {
      fail("6. Integração real Supabase", err);
    }
  } finally {
    // Limpeza cirúrgica exclusiva pelos IDs criados neste script
    for (const cid of createdCartaoIds) {
      await supabaseAdmin.from("cartoes").delete().eq("id", cid);
    }
    for (const bid of createdBaralhoIds) {
      await supabaseAdmin.from("baralhos").delete().eq("id", bid);
    }
    for (const aid of createdAlunoIds) {
      await supabaseAdmin.from("alunos").delete().eq("id", aid);
    }
    for (const sid of createdSolicitacaoIds) {
      await supabaseAdmin.from("solicitacoes_cadastro_alunos").delete().eq("id", sid);
    }
    for (const uid of createdAuthUserIds) {
      await supabaseAdmin.from("perfis").delete().eq("id", uid);
      await supabaseAdmin.auth.admin.deleteUser(uid);
    }
  }

  console.log(`\nResumo: ${passed} passaram, ${failed} falharam.`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error("Erro fatal:", err);
  process.exit(1);
});
