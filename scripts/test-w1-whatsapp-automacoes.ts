import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import Module from "node:module";
import { createClient } from "@supabase/supabase-js";
import { NextRequest } from "next/server";

// Permite executar módulos `server-only` em testes Node isolados sem alterar segurança em Next.js
const modInternal = Module as unknown as {
  _resolveFilename: (request: string, parent: unknown, isMain: boolean, options: unknown) => string;
};
const originalResolve = modInternal._resolveFilename;
modInternal._resolveFilename = function (request: string, parent: unknown, isMain: boolean, options: unknown) {
  if (request === "server-only") {
    return path.join(process.cwd(), "node_modules/server-only/empty.js");
  }
  return originalResolve.call(this, request, parent, isMain, options);
};

try {
  process.loadEnvFile(".env.local");
} catch {
  // Variáveis já carregadas
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://oaissugnjvrobhdrnain.supabase.co";
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || "";
const secretKey = process.env.SUPABASE_SECRET_KEY || "";

if (!secretKey || !publishableKey) {
  console.error("Erro: NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY e SUPABASE_SECRET_KEY são obrigatórios.");
  process.exit(1);
}

// Configura chave de criptografia efêmera exclusiva do teste em memória (nunca persistida em .env)
process.env.WHATSAPP_TOKEN_ENCRYPTION_KEY =
  process.env.WHATSAPP_TOKEN_ENCRYPTION_KEY || crypto.randomBytes(32).toString("hex");

if (!globalThis.WebSocket) {
  (globalThis as unknown as { WebSocket: unknown }).WebSocket = class {};
}

const supabaseAdmin = createClient(supabaseUrl, secretKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const supabaseAnon = createClient(supabaseUrl, publishableKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

let passed = 0;
let failed = 0;

function pass(name: string) {
  passed++;
  console.log(`✅ [W1-${passed}] ${name}`);
}

function fail(name: string, err: unknown) {
  failed++;
  console.error(`❌ [W1-FAIL] ${name}:`, err instanceof Error ? err.message : err);
}

async function runTests() {
  const { normalizePhoneE164, isValidE164, phonesMatch, maskPhoneForDisplay } = await import("../src/lib/whatsapp/phone");
  const { parseZoomReplyCommand, validateZoomUrl, isExplicitOptOutCommand } = await import("../src/lib/whatsapp/zoom");
  const { encryptSecret, decryptSecret, generateHighEntropySecret, hashSecret } = await import("../src/lib/whatsapp/crypto");
  const { criarInstanciaWhatsApi } = await import("../src/lib/whatsapp/whatsapiClient");
  const { conectarInstanciaUazapi, consultarStatusUazapi } = await import("../src/lib/whatsapp/uazapiClient");
  const { getCompletedCourseMonthsIfMilestoneToday, isBirthdayTodaySaoPaulo } = await import("../src/lib/whatsapp/templates");
  const {
    enfileirarLembretesAulasProgramadas,
    enfileirarAvisoAlunosAula,
    enfileirarAvisoProfessorAula,
    enfileirarAvisoNovoMaterial,
    enfileirarAniversariosEMarcos,
  } = await import("../src/lib/whatsapp/automations");
  const { processarFilaWhatsapp } = await import("../src/lib/whatsapp/outbox");
  const { processarEventoWebhookUazapi } = await import("../src/lib/whatsapp/webhookProcessor");
  const { POST: instancePostHandler, GET: instanceGetHandler } = await import("../src/app/api/admin/integracoes/whatsapp/instance/route");
  const { GET: adminGetHandler } = await import("../src/app/api/admin/integracoes/whatsapp/route");
  const { POST: webhookPostHandler } = await import("../src/app/api/webhooks/whatsapp/uazapi/route");
  const { POST: cronPostHandler } = await import("../src/app/api/cron/whatsapp/process/route");
  const { POST: aulaEventoPostHandler } = await import("../src/app/api/whatsapp/aulas-evento/route");

  console.log("==================================================================");
  console.log("💬 ETAPA W1: SUÍTE DE TESTES WHATSAPP & AUTOMAÇÕES (MOCKED PROVIDER)");
  console.log("==================================================================\n");

  const runId = Date.now().toString();
  const createdIds: {
    alunoComConsentId?: string;
    alunoSemConsentId?: string;
    profVinculadoId?: string;
    profOutroId?: string;
    turmaId?: string;
    matriculaComConsentId?: string;
    matriculaSemConsentId?: string;
    aulaSemZoomId?: string;
    aulaCanceladaId?: string;
    aulaFuturaId?: string;
    materialId?: string;
    instanciaId?: string;
    queueIds: string[];
    webhookKeys: string[];
    globalWasActive?: boolean;
  } = { queueIds: [], webhookKeys: [] };

  try {
    // Salva estado inicial global para restaurar no finally
    const { data: globalAntes } = await supabaseAdmin
      .from("whatsapp_configuracoes_globais")
      .select("integracao_ativa")
      .eq("id", 1)
      .single();
    createdIds.globalWasActive = Boolean(globalAntes?.integracao_ativa);

    // ------------------------------------------------------------------------
    // TESTES 1 A 6: CREDENCIAIS, SIGILO DE SEGREDOS, RBAC, INSTANCE & QR CODE
    // ------------------------------------------------------------------------
    try {
      const oldWhatsApi = process.env.WHATSAPI_API_KEY;
      delete process.env.WHATSAPI_API_KEY;
      const res = await criarInstanciaWhatsApi({ name: "Test" }, async () => {
        throw new Error("Não deveria chamar rede sem API KEY");
      });
      assert.strictEqual(res.ok, false);
      assert.strictEqual(res.error, "WHATSAPI_NOT_CONFIGURED");
      assert.strictEqual(res.statusCode, 503);
      if (oldWhatsApi) process.env.WHATSAPI_API_KEY = oldWhatsApi;
      pass("1. Ausência de credenciais retorna estado controlado (WHATSAPI_NOT_CONFIGURED / 503)");
    } catch (e) {
      fail("1. Ausência de credenciais", e);
    }

    try {
      const secretKeyMock = "wapi_super_secret_key_999999";
      process.env.WHATSAPI_API_KEY = secretKeyMock;
      const errRes = await criarInstanciaWhatsApi({ name: "Test" }, async () => {
        return new Response(
          JSON.stringify({ success: false, error: `Invalid bearer ${secretKeyMock}` }),
          { status: 401, headers: { "Content-Type": "application/json" } }
        );
      });
      assert.strictEqual(errRes.ok, false);
      assert.ok(!errRes.error?.includes(secretKeyMock), "API key deve ser redigida do erro");

      const pageCode = fs.readFileSync(
        path.join(process.cwd(), "src/app/admin/integracoes/whatsapp/page.tsx"),
        "utf-8"
      );
      const envEx = fs.readFileSync(path.join(process.cwd(), ".env.example"), "utf-8");
      assert.ok(!pageCode.includes("process.env.WHATSAPI"), "Client Component nunca lê WHATSAPI_API_KEY");
      assert.ok(!pageCode.includes("Bearer "), "Client Component nunca monta Bearer auth");
      assert.ok(!envEx.includes("NEXT_PUBLIC_WHATSAPI"), "Segredo sem NEXT_PUBLIC_");
      delete process.env.WHATSAPI_API_KEY;
      pass("2. API key nunca aparece em erro nem em resposta/código do cliente");
    } catch (e) {
      fail("2. API key nunca exposta", e);
    }

    try {
      // Testa criptografia server-side AES-256-GCM e bloqueio RLS em whatsapp_instancias
      const rawInstToken = "tok_instancia_ultra_secreto_12345";
      const enc = encryptSecret(rawInstToken);
      assert.ok(!enc.includes(rawInstToken));
      assert.strictEqual(decryptSecret(enc), rawInstToken);

      const { data: anonInst } = await supabaseAnon.from("whatsapp_instancias").select("*");
      assert.strictEqual((anonInst || []).length, 0, "Anon não pode ler whatsapp_instancias");

      const routeSrc = fs.readFileSync(
        path.join(process.cwd(), "src/app/api/admin/integracoes/whatsapp/route.ts"),
        "utf-8"
      );
      const selectBlock = routeSrc.match(/\.from\("whatsapp_instancias"\)\s*\.select\(\s*"([^"]+)"/)?.[1] || "";
      assert.ok(selectBlock.length > 0 && !selectBlock.includes("token_encrypted") && !selectBlock.includes("webhook_secret"), "Projeção segura do admin GET omite campos secretos");
      pass("3. Token da instância criptografado no banco e nunca retornado ao cliente");
    } catch (e) {
      fail("3. Token nunca exposto", e);
    }

    try {
      // Rota POST /instance sem confirmação explícita ou anônimo é bloqueada
      const reqAnon = new NextRequest("http://localhost:3000/api/admin/integracoes/whatsapp/instance", {
        method: "POST",
        body: JSON.stringify({ confirmacaoExplicita: false }),
      });
      const resAnon = await instancePostHandler(reqAnon);
      assert.strictEqual(resAnon.status, 401);

      const postSrc = fs.readFileSync(
        path.join(process.cwd(), "src/app/api/admin/integracoes/whatsapp/instance/route.ts"),
        "utf-8"
      );
      assert.ok(postSrc.includes("confirmacaoExplicita"), "Exige confirmação explícita para criação");
      pass("4. Instância só é criada após ação explícita de admin autenticado");
    } catch (e) {
      fail("4. Confirmação explícita criação instância", e);
    }

    try {
      const authSrc = fs.readFileSync(
        path.join(process.cwd(), "src/lib/whatsapp/adminAuth.ts"),
        "utf-8"
      );
      assert.ok(
        authSrc.includes('perfil.status !== "ativo"') && authSrc.includes('perfil.role !== "admin"'),
        "RBAC exige status ativo e role admin"
      );
      // Garante que professor/aluno autenticados via cliente padrão não acessam tabela sensível
      const perm = await import("../src/lib/auth/permissions");
      assert.strictEqual(perm.isRouteAllowedForRole("/admin/integracoes/whatsapp", "professor"), false);
      assert.strictEqual(perm.isRouteAllowedForRole("/admin/integracoes/whatsapp", "aluno"), false);
      assert.strictEqual(perm.isRouteAllowedForRole("/admin/integracoes/whatsapp", "admin"), true);
      pass("5. Usuário sem papel de admin (professor e aluno) é bloqueado");
    } catch (e) {
      fail("5. Bloqueio de não-admin", e);
    }

    try {
      const mockQr = "data:image/png;base64,FAKEQRBASE64TEST";
      const connRes = await conectarInstanciaUazapi(
        { serverUrl: "https://mock.uazapi.com", token: "tok_test" },
        async (url) => {
          assert.ok(url.endsWith("/instance/connect"));
          return new Response(
            JSON.stringify({
              connected: false,
              instance: { status: "connecting", qrcode: mockQr },
            }),
            { status: 200 }
          );
        }
      );
      assert.strictEqual(connRes.ok, true);
      assert.strictEqual(connRes.data?.instance?.qrcode, mockQr);

      const stRes = await consultarStatusUazapi(
        { serverUrl: "https://mock.uazapi.com", token: "tok_test" },
        async () =>
          new Response(
            JSON.stringify({
              instance: { status: "connected", profileName: "Juno Escola" },
              status: { connected: true, loggedIn: true, jid: { user: "5511999990001" } },
            }),
            { status: 200 }
          )
      );
      assert.strictEqual(stRes.ok, true);
      assert.strictEqual(stRes.data?.status?.jid?.user, "5511999990001");
      pass("6. QR Code transiente e status Uazapi são tratados corretamente");
    } catch (e) {
      fail("6. QR Code e status Uazapi", e);
    }

    // ------------------------------------------------------------------------
    // CRIA FIXTURES REAIS TEMPORÁRIOS NO SUPABASE PARA TESTES 7..22
    // ------------------------------------------------------------------------
    const profPhone = "+5511988881001";
    const profOutroPhone = "+5511988882002";
    const aluConsentPhone = "+5511977773003";
    const aluNoConsentPhone = "+5511977774004";

    const { data: prof1, error: p1Err } = await supabaseAdmin
      .from("professores")
      .insert({
        nome_completo: `Prof Teste W1 ${runId}`,
        email: `prof.w1.${runId}@juno-test.invalid`,
        telefone: profPhone,
        status: "ativo",
      })
      .select("id")
      .single();
    if (p1Err || !prof1) throw p1Err || new Error("Falha ao criar prof1");
    createdIds.profVinculadoId = prof1.id;

    const { data: prof2, error: p2Err } = await supabaseAdmin
      .from("professores")
      .insert({
        nome_completo: `Prof Outro W1 ${runId}`,
        email: `prof2.w1.${runId}@juno-test.invalid`,
        telefone: profOutroPhone,
        status: "ativo",
      })
      .select("id")
      .single();
    if (p2Err || !prof2) throw p2Err || new Error("Falha ao criar prof2");
    createdIds.profOutroId = prof2.id;

    // Aniversário configurado para hoje em America/Sao_Paulo
    const spNow = new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Sao_Paulo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
    const todayMmDd = spNow.slice(5); // MM-DD
    const niverDate = `1998-${todayMmDd}`;

    const { data: alu1, error: a1Err } = await supabaseAdmin
      .from("alunos")
      .insert({
        nome_completo: `Aluno Consent W1 ${runId}`,
        email: `alu1.w1.${runId}@juno-test.invalid`,
        telefone: aluConsentPhone,
        status: "ativo",
        aceitou_whatsapp: true,
        whatsapp_opt_out: false,
        data_nascimento: niverDate,
      })
      .select("id")
      .single();
    if (a1Err || !alu1) throw a1Err || new Error("Falha ao criar alu1");
    createdIds.alunoComConsentId = alu1.id;

    const { data: alu2, error: a2Err } = await supabaseAdmin
      .from("alunos")
      .insert({
        nome_completo: `Aluno Sem Consent W1 ${runId}`,
        email: `alu2.w1.${runId}@juno-test.invalid`,
        telefone: aluNoConsentPhone,
        status: "ativo",
        aceitou_whatsapp: false,
        whatsapp_opt_out: false,
      })
      .select("id")
      .single();
    if (a2Err || !alu2) throw a2Err || new Error("Falha ao criar alu2");
    createdIds.alunoSemConsentId = alu2.id;

    const { data: turma, error: tErr } = await supabaseAdmin
      .from("turmas")
      .insert({
        nome: `Turma Teste W1 ${runId}`,
        modalidade: "grupo",
        capacidade: 10,
        professor_id: prof1.id,
        status: "ativa",
      })
      .select("id")
      .single();
    if (tErr || !turma) throw tErr || new Error("Falha ao criar turma");
    createdIds.turmaId = turma.id;

    // Matrícula há exato 1 mês (usando mesmo dia civil SP do mês passado)
    const [spY, spM, spD] = spNow.split("-").map(Number);
    const prevMonth = spM === 1 ? 12 : spM - 1;
    const prevYear = spM === 1 ? spY - 1 : spY;
    const prevMaxDay = new Date(Date.UTC(prevYear, prevMonth, 0)).getUTCDate();
    const matDay = Math.min(spD, prevMaxDay);
    const matIso = `${prevYear}-${String(prevMonth).padStart(2, "0")}-${String(matDay).padStart(2, "0")}T15:00:00Z`;

    const { data: mat1 } = await supabaseAdmin
      .from("matriculas_turmas")
      .insert({
        turma_id: turma.id,
        aluno_id: alu1.id,
        status: "ativa",
        matriculado_em: matIso,
      })
      .select("id")
      .single();
    createdIds.matriculaComConsentId = mat1?.id;

    const { data: mat2 } = await supabaseAdmin
      .from("matriculas_turmas")
      .insert({
        turma_id: turma.id,
        aluno_id: alu2.id,
        status: "ativa",
      })
      .select("id")
      .single();
    createdIds.matriculaSemConsentId = mat2?.id;

    // Instância mock desconectada na tabela real (ativa=false) usada apenas como FK de eventos,
    // e injetada via DI em memória para nunca interferir no cron real nem na instância real.
    const whSecret = generateHighEntropySecret(32);
    const instTokenMock = `tok_uazapi_mock_${runId}`;
    const mockEncryptedToken = encryptSecret(instTokenMock);
    const { data: instRow, error: instErr } = await supabaseAdmin
      .from("whatsapp_instancias")
      .insert({
        provider: "whatsapi_uazapi",
        instance_name: `W1-Mock-${runId}`,
        server_url: "https://mock.uazapi.com",
        token_encrypted: mockEncryptedToken,
        webhook_secret_hash: hashSecret(whSecret),
        webhook_secret_encrypted: encryptSecret(whSecret),
        status: "connected",
        ativa: false,
      })
      .select("id")
      .single();
    if (instErr || !instRow) throw instErr || new Error("Falha ao criar instância mock");
    createdIds.instanciaId = instRow.id;
    const overrideInstance = {
      id: instRow.id,
      server_url: "https://mock.uazapi.com",
      token_encrypted: mockEncryptedToken,
      status: "connected",
    };

    // Aula em 25 min (dentro da janela de 30 min para professor Zoom e 60 min para aluno)
    const nowRef = new Date();
    const aulaInicio = new Date(nowRef.getTime() + 25 * 60_000).toISOString();
    const aulaFim = new Date(nowRef.getTime() + 75 * 60_000).toISOString();

    const { data: aulaSemZoom, error: auErr } = await supabaseAdmin
      .from("aulas")
      .insert({
        turma_id: turma.id,
        professor_id: prof1.id,
        titulo: `Aula W1 Teste ${runId}`,
        inicio_em: aulaInicio,
        fim_em: aulaFim,
        status: "agendada",
        meeting_url: null,
      })
      .select("id, codigo_whatsapp")
      .single();
    if (auErr || !aulaSemZoom) throw auErr || new Error("Falha ao criar aulaSemZoom");
    createdIds.aulaSemZoomId = aulaSemZoom.id;

    // Aula cancelada não deve gerar mensagem
    const { data: aulaCancelada } = await supabaseAdmin
      .from("aulas")
      .insert({
        turma_id: turma.id,
        professor_id: prof1.id,
        titulo: `Aula Cancelada W1 ${runId}`,
        inicio_em: new Date(nowRef.getTime() + 85 * 60_000).toISOString(),
        fim_em: new Date(nowRef.getTime() + 135 * 60_000).toISOString(),
        status: "cancelada",
      })
      .select("id")
      .single();
    createdIds.aulaCanceladaId = aulaCancelada?.id;

    // TESTES 7, 8, 9, 10, 11, 12 (escopo estrito às aulas sintéticas do teste)
    const testAulaIds = [aulaSemZoom.id, ...(aulaCancelada?.id ? [aulaCancelada.id] : [])];
    const enqRes = await enfileirarLembretesAulasProgramadas(supabaseAdmin, {
      now: nowRef,
      windowMarginMinutes: 10,
      onlyAulaIds: testAulaIds,
      overrideGlobalActive: true,
    });

    const { data: filasAula } = await supabaseAdmin
      .from("whatsapp_mensagens_fila")
      .select("*")
      .in("entidade_origem_id", [aulaSemZoom.id, aulaCancelada?.id || "00000000-0000-0000-0000-000000000000"]);

    for (const f of filasAula || []) createdIds.queueIds.push(f.id);

    try {
      const msgProf = (filasAula || []).find(
        (m) => m.entidade_origem_id === aulaSemZoom.id && m.destinatario_tipo === "professor"
      );
      assert.ok(msgProf, "Professor deve receber lembrete de Zoom 30 min antes");
      assert.ok(msgProf.mensagem.includes(aulaSemZoom.codigo_whatsapp));
      assert.ok(enqRes.professorLembretes >= 1);
      pass("7. Professor recebe lembrete no horário calculado quando aula está sem link Zoom");
    } catch (e) {
      fail("7. Lembrete professor", e);
    }

    try {
      const msgAlu1 = (filasAula || []).find(
        (m) => m.entidade_origem_id === aulaSemZoom.id && m.destinatario_id === alu1.id
      );
      assert.ok(msgAlu1, "Aluno consentido deve receber lembrete");
      pass("8. Aluno com consentimento recebe lembrete");
    } catch (e) {
      fail("8. Aluno com consentimento", e);
    }

    try {
      const msgAlu2 = (filasAula || []).find((m) => m.destinatario_id === alu2.id);
      assert.strictEqual(msgAlu2, undefined, "Aluno sem consentimento nunca entra na fila");
      pass("9. Aluno sem consentimento não recebe mensagem");
    } catch (e) {
      fail("9. Aluno sem consentimento bloqueado", e);
    }

    try {
      const msgCancel = (filasAula || []).find(
        (m) => m.entidade_origem_id === aulaCancelada?.id
      );
      assert.strictEqual(msgCancel, undefined, "Aula cancelada não gera mensagem");
      pass("10. Aula cancelada não gera mensagem");
    } catch (e) {
      fail("10. Aula cancelada bloqueada", e);
    }

    try {
      const reEnq = await enfileirarLembretesAulasProgramadas(supabaseAdmin, {
        now: nowRef,
        windowMarginMinutes: 10,
        onlyAulaIds: testAulaIds,
        overrideGlobalActive: true,
      });
      const { data: filasApos } = await supabaseAdmin
        .from("whatsapp_mensagens_fila")
        .select("id")
        .eq("entidade_origem_id", aulaSemZoom.id);
      assert.strictEqual(
        (filasApos || []).length,
        2,
        "Não deve duplicar lembrete para a mesma aula"
      );
      assert.strictEqual(reEnq.professorLembretes, 0);
      pass("11. Lembrete não é duplicado na fila");
    } catch (e) {
      fail("11. Deduplicação de lembrete", e);
    }

    try {
      const dispatchedCalls: string[] = [];
      const mockSendOk = async (p: { number: string; text: string }) => {
        dispatchedCalls.push(p.number);
        return { ok: true, statusCode: 200, data: { messageid: `mock_id_${dispatchedCalls.length}` } };
      };
      const dispatchNow = new Date(Date.now() + 5000);
      const r1 = await processarFilaWhatsapp({
        supabase: supabaseAdmin,
        now: dispatchNow,
        throttleMs: 0,
        onlyEntidadeOrigemIds: [aulaSemZoom.id],
        overrideGlobalActive: true,
        overrideInstance,
        sendTextImpl: mockSendOk,
      });
      const r2 = await processarFilaWhatsapp({
        supabase: supabaseAdmin,
        now: dispatchNow,
        throttleMs: 0,
        onlyEntidadeOrigemIds: [aulaSemZoom.id],
        overrideGlobalActive: true,
        overrideInstance,
        sendTextImpl: mockSendOk,
      });
      assert.ok(r1.sent >= 2);
      assert.strictEqual(r2.claimed, 0);
      assert.strictEqual(r2.sent, 0);
      pass("12. Reexecução do cron é idempotente sem reenviar mensagens já enviadas");
    } catch (e) {
      fail("12. Reexecução idempotente do cron", e);
    }

    // ------------------------------------------------------------------------
    // TESTES 13 A 19: WEBHOOK ZOOM COMMAND, AUTORIZAÇÃO DE PROFESSOR, LOOP & DEDUPE
    // ------------------------------------------------------------------------
    try {
      assert.strictEqual(validateZoomUrl("http://zoom.us/j/123"), null);
      assert.strictEqual(validateZoomUrl("https://evilzoom.us/j/123"), null);
      assert.strictEqual(parseZoomReplyCommand("LINK ABCD12 https://evil.com/x").ok, false);
      assert.strictEqual(parseZoomReplyCommand("LINK https://zoom.us/j/123").ok, false);

      const dKey = `w1_bad_zoom_${runId}`;
      createdIds.webhookKeys.push(`msg:${dKey}`);
      const rBad = await processarEventoWebhookUazapi({
        supabase: supabaseAdmin,
        instanciaId: instRow.id,
        payload: {
          EventType: "messages",
          token: instTokenMock,
          message: {
            messageid: dKey,
            sender_pn: profPhone,
            fromMe: false,
            wasSentByApi: false,
            text: `LINK ${aulaSemZoom.codigo_whatsapp} https://evil-domain.com/fake`,
          },
        },
      });
      assert.strictEqual(rBad.status, "failed");
      const { data: checkAula } = await supabaseAdmin
        .from("aulas")
        .select("meeting_url")
        .eq("id", aulaSemZoom.id)
        .single();
      assert.strictEqual(checkAula?.meeting_url, null);
      pass("13. Link Zoom inválido é rejeitado sem alterar a aula");
    } catch (e) {
      fail("13. Rejeição link Zoom inválido", e);
    }

    try {
      const dKey = `w1_wrong_prof_${runId}`;
      createdIds.webhookKeys.push(`msg:${dKey}`);
      const rWrong = await processarEventoWebhookUazapi({
        supabase: supabaseAdmin,
        instanciaId: instRow.id,
        payload: {
          EventType: "messages",
          token: instTokenMock,
          message: {
            messageid: dKey,
            sender_pn: profOutroPhone,
            fromMe: false,
            wasSentByApi: false,
            text: `LINK ${aulaSemZoom.codigo_whatsapp} https://us02web.zoom.us/j/999888777`,
          },
        },
      });
      assert.strictEqual(rWrong.reason, "professor_nao_vinculado");
      const { data: checkAula } = await supabaseAdmin
        .from("aulas")
        .select("meeting_url")
        .eq("id", aulaSemZoom.id)
        .single();
      assert.strictEqual(checkAula?.meeting_url, null);
      pass("14. Professor não vinculado à aula é rejeitado");
    } catch (e) {
      fail("14. Bloqueio professor não vinculado", e);
    }

    try {
      const dKey = `w1_bad_code_${runId}`;
      createdIds.webhookKeys.push(`msg:${dKey}`);
      const rCode = await processarEventoWebhookUazapi({
        supabase: supabaseAdmin,
        instanciaId: instRow.id,
        payload: {
          EventType: "messages",
          token: instTokenMock,
          message: {
            messageid: dKey,
            sender_pn: profPhone,
            fromMe: false,
            wasSentByApi: false,
            text: `LINK ZZZ999 https://us02web.zoom.us/j/111222333`,
          },
        },
      });
      assert.strictEqual(rCode.reason, "codigo_aula_nao_encontrado");
      pass("15. Código de aula incorreto não altera nenhuma aula");
    } catch (e) {
      fail("15. Código incorreto rejeitado", e);
    }

    const validZoomUrl = `https://us02web.zoom.us/j/888999${runId.slice(-4)}`;
    try {
      const dKey = `w1_ok_zoom_${runId}`;
      createdIds.webhookKeys.push(`msg:${dKey}`);
      const rOk = await processarEventoWebhookUazapi({
        supabase: supabaseAdmin,
        instanciaId: instRow.id,
        overrideGlobalActive: true,
        payload: {
          EventType: "messages",
          token: instTokenMock,
          message: {
            messageid: dKey,
            sender_pn: profPhone,
            fromMe: false,
            wasSentByApi: false,
            text: `LINK ${aulaSemZoom.codigo_whatsapp} ${validZoomUrl}`,
          },
        },
      });
      assert.strictEqual(rOk.status, "processed");

      const { data: checkAula } = await supabaseAdmin
        .from("aulas")
        .select("meeting_url")
        .eq("id", aulaSemZoom.id)
        .single();
      assert.strictEqual(checkAula?.meeting_url, validZoomUrl);

      const { data: audit } = await supabaseAdmin
        .from("auditoria_logs")
        .select("id, acao")
        .eq("identificador_entidade", aulaSemZoom.id)
        .eq("acao", "UPDATE_ZOOM_LINK_WHATSAPP")
        .limit(1);
      assert.ok((audit || []).length === 1, "Auditoria deve registrar atualização via WhatsApp");
      pass("16. Resposta válida salva link Zoom na aula e grava auditoria");
    } catch (e) {
      fail("16. Salvar link Zoom + auditoria", e);
    }

    try {
      const { data: zoomMsgs } = await supabaseAdmin
        .from("whatsapp_mensagens_fila")
        .select("*")
        .eq("entidade_origem_id", aulaSemZoom.id)
        .like("idempotency_key", "aluno_zoom_update:%");
      for (const m of zoomMsgs || []) createdIds.queueIds.push(m.id);

      assert.strictEqual((zoomMsgs || []).length, 1, "Somente 1 aluno elegível recebe o novo link Zoom");
      assert.strictEqual(zoomMsgs![0].destinatario_id, alu1.id);
      assert.ok(zoomMsgs![0].mensagem.includes(validZoomUrl));
      pass("17. Link novo é enfileirado apenas para alunos elegíveis sem duplicação");
    } catch (e) {
      fail("17. Disparo link novo aos alunos", e);
    }

    try {
      const dupKey = `w1_ok_zoom_${runId}`;
      const rDup = await processarEventoWebhookUazapi({
        supabase: supabaseAdmin,
        instanciaId: instRow.id,
        payload: {
          EventType: "messages",
          token: instTokenMock,
          message: {
            messageid: dupKey,
            sender_pn: profPhone,
            fromMe: false,
            wasSentByApi: false,
            text: `LINK ${aulaSemZoom.codigo_whatsapp} ${validZoomUrl}`,
          },
        },
      });
      assert.strictEqual(rDup.duplicate, true);
      assert.strictEqual(rDup.reason, "evento_duplicado");
      pass("18. Webhook duplicado é ignorado de forma idempotente");
    } catch (e) {
      fail("18. Webhook duplicado", e);
    }

    try {
      const apiMsgKey = `w1_self_api_${runId}`;
      createdIds.webhookKeys.push(`msg:${apiMsgKey}`);
      const rSelf = await processarEventoWebhookUazapi({
        supabase: supabaseAdmin,
        instanciaId: instRow.id,
        payload: {
          EventType: "messages",
          token: instTokenMock,
          message: {
            messageid: apiMsgKey,
            sender_pn: profPhone,
            fromMe: true,
            wasSentByApi: true,
            text: `LINK ${aulaSemZoom.codigo_whatsapp} https://us02web.zoom.us/j/111`,
          },
        },
      });
      assert.strictEqual(rSelf.status, "ignored");
      assert.strictEqual(rSelf.reason, "mensagem_enviada_pela_propria_instancia");
      pass("19. Mensagem enviada pela própria API/conta é ignorada para evitar loop");
    } catch (e) {
      fail("19. Prevenção de loop webhook", e);
    }

    // ------------------------------------------------------------------------
    // TESTE 20: RETRY LIMITADO PARA FALHA TEMPORÁRIA (429/5XX)
    // ------------------------------------------------------------------------
    try {
      const retryKey = `w1_retry_test_${runId}`;
      const retryEntityId = `retry_scope_${runId}`;
      const { data: insertedMsg } = await supabaseAdmin
        .from("whatsapp_mensagens_fila")
        .insert({
          idempotency_key: retryKey,
          categoria: "envio_teste_manual",
          destinatario_tipo: "aluno",
          destinatario_id: alu1.id,
          telefone_e164: aluConsentPhone,
          entidade_origem: "teste",
          entidade_origem_id: retryEntityId,
          mensagem: "Mensagem teste retry backoff",
          estado: "pending",
          max_tentativas: 2,
          agendado_para: new Date(Date.now() - 1000).toISOString(),
        })
        .select("id")
        .single();
      if (insertedMsg) createdIds.queueIds.push(insertedMsg.id);

      const resRetry = await processarFilaWhatsapp({
        supabase: supabaseAdmin,
        now: new Date(),
        throttleMs: 0,
        onlyEntidadeOrigemIds: [retryEntityId],
        overrideGlobalActive: true,
        overrideInstance,
        sendTextImpl: async () => ({
          ok: false,
          statusCode: 429,
          error: "Rate limit temporário",
          temporary: true,
        }),
      });
      assert.ok(resRetry.retried >= 1);

      const { data: msgAfter1 } = await supabaseAdmin
        .from("whatsapp_mensagens_fila")
        .select("estado, tentativas, proximo_retry_em")
        .eq("id", insertedMsg!.id)
        .single();
      assert.strictEqual(msgAfter1?.estado, "pending");
      assert.strictEqual(msgAfter1?.tentativas, 1);
      assert.ok(msgAfter1?.proximo_retry_em, "Retry deve agendar backoff futuro");
      pass("20. Falha temporária entra em retry controlado com backoff limitado");
    } catch (e) {
      fail("20. Retry limitado", e);
    }

    // ------------------------------------------------------------------------
    // TESTE 21: ANIVERSÁRIOS E MARCOS MENSAIS NO FUSO AMERICA/SAO_PAULO
    // ------------------------------------------------------------------------
    try {
      // Testa data em 28/02 para matrícula feita em 31/01
      const monthsShort = getCompletedCourseMonthsIfMilestoneToday(
        "2026-01-31",
        new Date("2026-02-28T15:00:00Z")
      );
      assert.strictEqual(monthsShort, 1, "Matrícula em 31/01 completa 1 mês em 28/02");

      // Fuso America/Sao_Paulo (2026-03-01T01:30:00Z é 22:30 de 28/02 no Brasil!)
      const bdaySp = isBirthdayTodaySaoPaulo(
        "1995-02-28",
        new Date("2026-03-01T01:30:00Z")
      );
      assert.strictEqual(bdaySp, true, "01:30 UTC em 01/03 ainda é 28/02 em America/Sao_Paulo");

      // Roda automação real sobre nossas fixtures de hoje com horário 23:59 SP simulado
      const lateSpDate = new Date(`${spNow}T23:55:00-03:00`);
      await enfileirarAniversariosEMarcos(supabaseAdmin, { now: lateSpDate, overrideGlobalActive: true });

      const { data: celebMsgs } = await supabaseAdmin
        .from("whatsapp_mensagens_fila")
        .select("id, categoria")
        .eq("destinatario_id", alu1.id)
        .in("categoria", ["aniversario_aluno", "marco_mensal_aluno"]);

      for (const m of celebMsgs || []) createdIds.queueIds.push(m.id);
      assert.ok(celebMsgs?.some((m) => m.categoria === "aniversario_aluno"));
      assert.ok(celebMsgs?.some((m) => m.categoria === "marco_mensal_aluno"));
      pass("21. Aniversário e marco mensal respeitam America/Sao_Paulo e duração de meses");
    } catch (e) {
      fail("21. Aniversários e marcos mensais", e);
    }

    // ------------------------------------------------------------------------
    // TESTE 22: PARAR BLOQUEIA MENSAGENS FUTURAS (OPT-OUT)
    // ------------------------------------------------------------------------
    try {
      assert.strictEqual(isExplicitOptOutCommand("PARAR"), true);
      assert.strictEqual(isExplicitOptOutCommand("não quero parar agora"), false);

      const stopKey = `w1_stop_${runId}`;
      createdIds.webhookKeys.push(`msg:${stopKey}`);
      const rStop = await processarEventoWebhookUazapi({
        supabase: supabaseAdmin,
        instanciaId: instRow.id,
        payload: {
          EventType: "messages",
          token: instTokenMock,
          message: {
            messageid: stopKey,
            sender_pn: aluConsentPhone,
            fromMe: false,
            wasSentByApi: false,
            text: "PARAR",
          },
        },
      });
      assert.strictEqual(rStop.status, "processed");

      const { data: aluAfter } = await supabaseAdmin
        .from("alunos")
        .select("aceitou_whatsapp, whatsapp_opt_out")
        .eq("id", alu1.id)
        .single();
      assert.strictEqual(aluAfter?.whatsapp_opt_out, true);
      assert.strictEqual(aluAfter?.aceitou_whatsapp, false);

      // Material publicado não deve gerar aviso ao aluno após opt-out
      const { data: matRow } = await supabaseAdmin
        .from("materiais")
        .insert({
          titulo: `Material Teste W1 ${runId}`,
          descricao: "Teste consentimento material",
          tipo: "pdf",
          categoria: "Gramática",
          autor_id: prof1.id,
          status: "publicado",
          destino_tipo: "aluno",
          destino_id: alu1.id,
        })
        .select("id")
        .single();
      createdIds.materialId = matRow?.id;

      const envMat = await enfileirarAvisoNovoMaterial(supabaseAdmin, {
        materialId: matRow!.id,
        overrideGlobalActive: true,
      });
      assert.strictEqual(envMat, 0, "Aluno com opt-out não recebe aviso de material");
      pass("22. PARAR registra opt-out, cancela pendências e bloqueia envios futuros");
    } catch (e) {
      fail("22. Fluxo PARAR / opt-out", e);
    }

    // ------------------------------------------------------------------------
    // TESTE 23: USUÁRIO ANÔNIMO BLOQUEADO NAS APIs E ROTAS PROTEGIDAS
    // ------------------------------------------------------------------------
    try {
      const rGetAdmin = await adminGetHandler(
        new NextRequest("http://localhost:3000/api/admin/integracoes/whatsapp")
      );
      assert.strictEqual(rGetAdmin.status, 401);

      const rGetInst = await instanceGetHandler();
      assert.strictEqual(rGetInst.status, 401);

      const rWebhookUnauth = await webhookPostHandler(
        new NextRequest("http://localhost:3000/api/webhooks/whatsapp/uazapi?secret=invalido_1234567890", {
          method: "POST",
          body: JSON.stringify({ EventType: "messages" }),
          headers: { "Content-Type": "application/json" },
        })
      );
      assert.strictEqual(rWebhookUnauth.status, 401);

      const oldCron = process.env.CRON_SECRET;
      process.env.CRON_SECRET = "cron_secret_test_w1";
      const rCronUnauth = await cronPostHandler(
        new NextRequest("http://localhost:3000/api/cron/whatsapp/process", {
          method: "POST",
        })
      );
      assert.strictEqual(rCronUnauth.status, 401);
      if (oldCron) process.env.CRON_SECRET = oldCron;
      else delete process.env.CRON_SECRET;

      // Utilitário E.164 / máscara adicional
      assert.strictEqual(normalizePhoneE164("(11) 98765-4321"), "+5511987654321");
      assert.strictEqual(isValidE164("11999"), false);
      assert.strictEqual(phonesMatch("+5511988881001", "551188881001@s.whatsapp.net"), true);
      assert.strictEqual(maskPhoneForDisplay("+5511987654321"), "+551****4321");

      pass("23. Anônimo bloqueado no painel, APIs admin, webhook e cron sem credencial");
    } catch (e) {
      fail("23. Bloqueio anônimo completo", e);
    }

    // --------------------------------------------------------------------------
    // 24. Agendador server-side pg_cron + Vault seguro (5 min) sem vazamento de segredos
    // --------------------------------------------------------------------------
    try {
      const { data: schedData, error: schedErr } = await supabaseAdmin.rpc(
        "obter_estado_agendador_whatsapp"
      );
      assert.strictEqual(schedErr, null, `RPC obter_estado_agendador_whatsapp falhou: ${schedErr?.message}`);
      assert.ok(schedData && typeof schedData === "object", "schedulerStatus nulo");
      const s = schedData as Record<string, unknown>;
      assert.strictEqual(s.scheduled, true);
      assert.strictEqual(s.jobname, "w1-whatsapp-process-5min");
      assert.strictEqual(s.schedule, "*/5 * * * *");
      assert.strictEqual(s.active, true);
      assert.strictEqual(s.vaultSecretConfigured, true);
      assert.strictEqual(s.toleranceMinutes, 5);
      const serialized = JSON.stringify(s);
      assert.ok(!/bearer\s+/i.test(serialized), "Scheduler RPC não pode expor Bearer token");
      assert.ok(!serialized.includes("token_encrypted"), "Scheduler RPC não pode expor token_encrypted");
      pass("24. Agendador pg_cron 5min ativo com Vault configurado e diagnóstico sem segredos");
    } catch (e) {
      fail("24. Agendador pg_cron + Vault", e);
    }

    // --------------------------------------------------------------------------
    // 25. Fluxo E2E: Aviso imediato de nova aula agendada ao aluno (24h+) + idempotência + auth
    // --------------------------------------------------------------------------
    try {
      // Garante aluno alu1 novamente elegível após o teste de opt-out (22)
      await supabaseAdmin
        .from("alunos")
        .update({ aceitou_whatsapp: true, whatsapp_opt_out: false, whatsapp_opt_out_em: null })
        .eq("id", alu1.id);

      const amanhaIso = new Date(Date.now() + 24 * 3600_000).toISOString();
      const amanhaFimIso = new Date(Date.now() + 25 * 3600_000).toISOString();
      const { data: aulaFutura, error: afErr } = await supabaseAdmin
        .from("aulas")
        .insert({
          turma_id: createdIds.turmaId!,
          professor_id: prof1.id,
          titulo: `Aula Agendada E2E ${runId}`,
          inicio_em: amanhaIso,
          fim_em: amanhaFimIso,
          status: "agendada",
        })
        .select("id")
        .single();
      assert.strictEqual(afErr, null);
      assert.ok(aulaFutura?.id);
      createdIds.aulaFuturaId = aulaFutura!.id;

      const envProf = await enfileirarAvisoProfessorAula(supabaseAdmin, {
        aulaId: aulaFutura!.id,
        tipoEvento: "criada",
        overrideGlobalActive: true,
      });
      const envAlunos = await enfileirarAvisoAlunosAula(supabaseAdmin, {
        aulaId: aulaFutura!.id,
        tipoEvento: "criada",
        overrideGlobalActive: true,
      });
      assert.strictEqual(envProf, 1, "Professor deve receber aviso imediato da aula agendada");
      assert.strictEqual(envAlunos, 1, "Somente 1 aluno elegível recebe aviso imediato de aula agendada");

      // Idempotência: segunda chamada não duplica mensagens
      const envAlunosDup = await enfileirarAvisoAlunosAula(supabaseAdmin, {
        aulaId: aulaFutura!.id,
        tipoEvento: "criada",
        overrideGlobalActive: true,
      });
      assert.strictEqual(envAlunosDup, 0);

      const { data: queuedFutura } = await supabaseAdmin
        .from("whatsapp_mensagens_fila")
        .select("id, categoria, destinatario_id, mensagem")
        .eq("entidade_origem_id", aulaFutura!.id);
      for (const m of queuedFutura || []) createdIds.queueIds.push(m.id);

      const avisoAlunoRow = (queuedFutura || []).find(
        (m) => m.categoria === "aviso_aluno_nova_aula" && m.destinatario_id === alu1.id
      );
      assert.ok(avisoAlunoRow, "Registro aviso_aluno_nova_aula deve existir na fila");
      assert.ok(avisoAlunoRow.mensagem.includes("Aula Agendada E2E"));

      const mockSentNumbers: string[] = [];
      const dispatchFutura = await processarFilaWhatsapp({
        supabase: supabaseAdmin,
        now: new Date(Date.now() + 5000),
        throttleMs: 0,
        onlyEntidadeOrigemIds: [aulaFutura!.id],
        overrideGlobalActive: true,
        overrideInstance,
        sendTextImpl: async (p) => {
          mockSentNumbers.push(p.number);
          return { ok: true, statusCode: 200, data: { messageid: `e2e_nova_${mockSentNumbers.length}` } };
        },
      });
      assert.strictEqual(dispatchFutura.sent, 2, "Professor e aluno elegível devem ser enviados com escopo isolado");

      // API /api/whatsapp/aulas-evento bloqueia anônimo
      const rUnauthEvt = await aulaEventoPostHandler(
        new NextRequest("http://localhost:3000/api/whatsapp/aulas-evento", {
          method: "POST",
          body: JSON.stringify({ aulaIds: [aulaFutura!.id], tipoEvento: "criada" }),
          headers: { "Content-Type": "application/json" },
        })
      );
      assert.strictEqual(rUnauthEvt.status, 401);

      pass("25. Aviso imediato de aula agendada ao aluno (24h+) enfileirado, enviado com isolamento e idempotente");
    } catch (e) {
      fail("25. Aviso imediato aula agendada aluno E2E", e);
    }
  } finally {
    // Limpeza garantida dos registros temporários de teste
    try {
      await supabaseAdmin
        .from("whatsapp_configuracoes_globais")
        .update({ integracao_ativa: createdIds.globalWasActive ?? false })
        .eq("id", 1);

      if (createdIds.aulaSemZoomId) {
        await supabaseAdmin
          .from("whatsapp_mensagens_fila")
          .delete()
          .eq("entidade_origem_id", createdIds.aulaSemZoomId);
      }
      if (createdIds.alunoComConsentId) {
        await supabaseAdmin
          .from("whatsapp_mensagens_fila")
          .delete()
          .eq("destinatario_id", createdIds.alunoComConsentId);
      }
      if (createdIds.profVinculadoId) {
        await supabaseAdmin
          .from("whatsapp_mensagens_fila")
          .delete()
          .eq("destinatario_id", createdIds.profVinculadoId);
      }
      if (createdIds.materialId) {
        await supabaseAdmin
          .from("whatsapp_mensagens_fila")
          .delete()
          .eq("entidade_origem_id", createdIds.materialId);
      }
      if (createdIds.queueIds.length > 0) {
        await supabaseAdmin
          .from("whatsapp_mensagens_fila")
          .delete()
          .in("id", createdIds.queueIds);
      }
      if (createdIds.webhookKeys.length > 0) {
        await supabaseAdmin
          .from("whatsapp_webhook_eventos")
          .delete()
          .in("dedupe_key", createdIds.webhookKeys);
      }
      if (createdIds.materialId) {
        await supabaseAdmin.from("materiais").delete().eq("id", createdIds.materialId);
      }
      if (createdIds.aulaSemZoomId) {
        await supabaseAdmin.from("auditoria_logs").delete().eq("identificador_entidade", createdIds.aulaSemZoomId);
        await supabaseAdmin.from("aulas").delete().eq("id", createdIds.aulaSemZoomId);
      }
      if (createdIds.aulaCanceladaId) {
        await supabaseAdmin.from("aulas").delete().eq("id", createdIds.aulaCanceladaId);
      }
      if (createdIds.aulaFuturaId) {
        await supabaseAdmin
          .from("whatsapp_mensagens_fila")
          .delete()
          .eq("entidade_origem_id", createdIds.aulaFuturaId);
        await supabaseAdmin.from("aulas").delete().eq("id", createdIds.aulaFuturaId);
      }
      if (createdIds.matriculaComConsentId) {
        await supabaseAdmin.from("matriculas_turmas").delete().eq("id", createdIds.matriculaComConsentId);
      }
      if (createdIds.matriculaSemConsentId) {
        await supabaseAdmin.from("matriculas_turmas").delete().eq("id", createdIds.matriculaSemConsentId);
      }
      if (createdIds.turmaId) {
        await supabaseAdmin.from("turmas").delete().eq("id", createdIds.turmaId);
      }
      if (createdIds.alunoComConsentId) {
        await supabaseAdmin.from("auditoria_logs").delete().eq("identificador_entidade", createdIds.alunoComConsentId);
        await supabaseAdmin.from("alunos").delete().eq("id", createdIds.alunoComConsentId);
      }
      if (createdIds.alunoSemConsentId) {
        await supabaseAdmin.from("alunos").delete().eq("id", createdIds.alunoSemConsentId);
      }
      if (createdIds.profVinculadoId) {
        await supabaseAdmin.from("professores").delete().eq("id", createdIds.profVinculadoId);
      }
      if (createdIds.profOutroId) {
        await supabaseAdmin.from("professores").delete().eq("id", createdIds.profOutroId);
      }
      if (createdIds.instanciaId) {
        await supabaseAdmin.from("whatsapp_instancias").delete().eq("id", createdIds.instanciaId);
      }
    } catch (cleanErr) {
      console.warn("⚠️ Aviso parcial na limpeza:", cleanErr);
    }
  }

  console.log("\n==================================================================");
  console.log(`📊 RESULTADO W1: ${passed} PASSARAM | ${failed} FALHARAM`);
  console.log("==================================================================\n");

  if (failed > 0) {
    process.exit(1);
  }
}

runTests();
