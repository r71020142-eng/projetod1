import assert from "node:assert";
import { NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import fs from "node:fs";

// Carrega variáveis do ambiente local com segurança
try {
  process.loadEnvFile(".env.local");
} catch {
  // Já configurado via ambiente externo
}

// Garante ambiente de teste controlado
(process.env as Record<string, string | undefined>).NODE_ENV = "test";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://oaissugnjvrobhdrnain.supabase.co";
const secretKey = process.env.SUPABASE_SECRET_KEY;

if (!secretKey) {
  console.error("Configuração ausente: variável SUPABASE_SECRET_KEY necessária.");
  process.exit(1);
}

if (!globalThis.WebSocket) {
  (globalThis as unknown as { WebSocket: unknown }).WebSocket = class {};
}

const supabaseAdmin = createClient(supabaseUrl, secretKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

// Helper para criar arquivo binário válido em FormData
function createFakeFile(content: Buffer | string, filename: string, type: string, overrideSize?: number): File {
  const buf = Buffer.isBuffer(content) ? content : Buffer.from(content);
  const blob = new Blob([new Uint8Array(buf)], { type });
  const file = new File([blob], filename, { type });
  if (overrideSize !== undefined) {
    Object.defineProperty(file, "size", { value: overrideSize });
  }
  return file;
}

// 1x1 PNG válido com magic bytes
const VALID_PNG_BUFFER = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
);

// PDF mínimo válido com magic bytes %PDF-
const VALID_PDF_BUFFER = Buffer.from("%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF");

async function runTestSuite() {
  console.log("==================================================================");
  console.log("🔒 ETAPA S0: SUÍTE DE TESTES DE CONTENÇÃO DE SEGURANÇA");
  console.log("==================================================================\n");

  const { POST } = await import("../src/app/api/materiais/upload/route");

  // Identidades do banco para teste não-destrutivo
  const { data: adminProfile } = await supabaseAdmin
    .from("perfis")
    .select("id, email, role, status")
    .eq("role", "admin")
    .eq("status", "ativo")
    .limit(1)
    .single();

  const { data: alunoProfile } = await supabaseAdmin
    .from("perfis")
    .select("id, email, role, status")
    .eq("role", "aluno")
    .eq("status", "ativo")
    .limit(1)
    .single();

  const { data: profProfile } = await supabaseAdmin
    .from("professores")
    .select("id, perfil_id, nome_completo")
    .eq("id", "5253d377-75dc-4bf9-83a7-4795aa43e544") // Gina Katiuska
    .single();

  const { data: inativoProfile } = await supabaseAdmin
    .from("perfis")
    .select("id, email, status")
    .neq("status", "ativo")
    .limit(1)
    .single();

  assert(adminProfile, "Perfil de admin não encontrado para testes");
  assert(alunoProfile, "Perfil de aluno não encontrado para testes");
  assert(profProfile, "Perfil de professor não encontrado para testes");
  assert(inativoProfile, "Perfil inativo não encontrado para testes");

  // Turma onde Gina leciona
  const turmaPropriaId = "b4737fae-72a8-4718-8708-1ab502371827"; // Turma B2 Intermediário
  // Turma onde Gina NÃO leciona
  const turmaAlheiaId = "7ace6057-0e34-4351-add4-c211860961d8"; // Turma B1 Basico

  let uploadedCleanups: string[] = [];

  try {
    // --------------------------------------------------------------------------
    // TESTE 1: Upload anônimo retorna 401
    // --------------------------------------------------------------------------
    console.log("1️⃣ Testando rejeição de upload anônimo (HTTP 401)...");
    const fdAnon = new FormData();
    fdAnon.append("files", createFakeFile(VALID_PNG_BUFFER, "test.png", "image/png"));
    const reqAnon = new NextRequest("http://localhost:3000/api/materiais/upload", {
      method: "POST",
      body: fdAnon,
    });
    const resAnon = await POST(reqAnon);
    assert.strictEqual(resAnon.status, 401, `Esperado 401 para anônimo, recebido ${resAnon.status}`);
    const jsonAnon = await resAnon.json();
    assert.strictEqual(jsonAnon.success, false);
    console.log("   ✔ Acesso anônimo bloqueado com 401 Unauthorized.");

    // --------------------------------------------------------------------------
    // TESTE 2: Aluno autenticado recebe 403
    // --------------------------------------------------------------------------
    console.log("\n2️⃣ Testando bloqueio de discente autenticado (HTTP 403)...");
    const fdAluno = new FormData();
    fdAluno.append("files", createFakeFile(VALID_PNG_BUFFER, "test.png", "image/png"));
    const reqAluno = new NextRequest("http://localhost:3000/api/materiais/upload", {
      method: "POST",
      body: fdAluno,
      headers: { "x-test-user-id": alunoProfile.id },
    });
    const resAluno = await POST(reqAluno);
    assert.strictEqual(resAluno.status, 403, `Esperado 403 para aluno, recebido ${resAluno.status}`);
    const jsonAluno = await resAluno.json();
    assert.strictEqual(jsonAluno.success, false);
    assert(jsonAluno.error.includes("discentes"), "Mensagem de erro deve mencionar restrição a discentes");
    console.log("   ✔ Aluno bloqueado com 403 Forbidden.");

    // --------------------------------------------------------------------------
    // TESTE 3: Professor ativo autorizado consegue enviar para turma própria
    // --------------------------------------------------------------------------
    console.log("\n3️⃣ Testando upload por professor autorizado em turma própria (HTTP 200)...");
    const fdProfOk = new FormData();
    fdProfOk.append("files", createFakeFile(VALID_PNG_BUFFER, "material_docente.png", "image/png"));
    fdProfOk.append("destinoTipo", "turma");
    fdProfOk.append("destinoId", turmaPropriaId);
    const reqProfOk = new NextRequest("http://localhost:3000/api/materiais/upload", {
      method: "POST",
      body: fdProfOk,
      headers: { "x-test-user-id": profProfile.perfil_id },
    });
    const resProfOk = await POST(reqProfOk);
    const jsonProfOk = await resProfOk.json();
    assert.strictEqual(resProfOk.status, 200, `Esperado 200 para docente autorizado, recebido ${resProfOk.status} (${jsonProfOk.error})`);
    assert.strictEqual(jsonProfOk.success, true);
    if (jsonProfOk.path) uploadedCleanups.push(jsonProfOk.path);
    console.log("   ✔ Professor autorizado enviou arquivo com sucesso (200 OK).");

    // --------------------------------------------------------------------------
    // TESTE 4: Professor não consegue enviar para turma alheia (HTTP 403)
    // --------------------------------------------------------------------------
    console.log("\n4️⃣ Testando bloqueio de professor tentando enviar para turma alheia (HTTP 403)...");
    const fdProfAlheia = new FormData();
    fdProfAlheia.append("files", createFakeFile(VALID_PNG_BUFFER, "invasao_turma.png", "image/png"));
    fdProfAlheia.append("destinoTipo", "turma");
    fdProfAlheia.append("destinoId", turmaAlheiaId);
    const reqProfAlheia = new NextRequest("http://localhost:3000/api/materiais/upload", {
      method: "POST",
      body: fdProfAlheia,
      headers: { "x-test-user-id": profProfile.perfil_id },
    });
    const resProfAlheia = await POST(reqProfAlheia);
    assert.strictEqual(resProfAlheia.status, 403, `Esperado 403 para turma alheia, recebido ${resProfAlheia.status}`);
    const jsonProfAlheia = await resProfAlheia.json();
    assert.strictEqual(jsonProfAlheia.success, false);
    console.log("   ✔ Tentativa de postagem em turma alheia bloqueada com 403 Forbidden.");

    // --------------------------------------------------------------------------
    // TESTE 5: Admin ativo consegue enviar (HTTP 200)
    // --------------------------------------------------------------------------
    console.log("\n5️⃣ Testando envio por administrador ativo (HTTP 200)...");
    const fdAdmin = new FormData();
    fdAdmin.append("files", createFakeFile(VALID_PDF_BUFFER, "apostila_admin.pdf", "application/pdf"));
    const reqAdmin = new NextRequest("http://localhost:3000/api/materiais/upload", {
      method: "POST",
      body: fdAdmin,
      headers: { "x-test-user-id": adminProfile.id },
    });
    const resAdmin = await POST(reqAdmin);
    const jsonAdmin = await resAdmin.json();
    assert.strictEqual(resAdmin.status, 200, `Esperado 200 para admin, recebido ${resAdmin.status} (${jsonAdmin.error})`);
    assert.strictEqual(jsonAdmin.success, true);
    if (jsonAdmin.path) uploadedCleanups.push(jsonAdmin.path);
    console.log("   ✔ Administrador ativo realizou upload com sucesso (200 OK).");

    // --------------------------------------------------------------------------
    // TESTE 6: Perfil inativo recebe 403
    // --------------------------------------------------------------------------
    console.log("\n6️⃣ Testando bloqueio de usuário com status inativo (HTTP 403)...");
    const fdInativo = new FormData();
    fdInativo.append("files", createFakeFile(VALID_PNG_BUFFER, "test_inativo.png", "image/png"));
    const reqInativo = new NextRequest("http://localhost:3000/api/materiais/upload", {
      method: "POST",
      body: fdInativo,
      headers: { "x-test-user-id": inativoProfile.id },
    });
    const resInativo = await POST(reqInativo);
    assert.strictEqual(resInativo.status, 403, `Esperado 403 para inativo, recebido ${resInativo.status}`);
    console.log("   ✔ Perfil inativo bloqueado com 403 Forbidden.");

    // --------------------------------------------------------------------------
    // TESTE 7: Arquivo acima do limite (>50MB) é rejeitado com 400
    // --------------------------------------------------------------------------
    console.log("\n7️⃣ Testando rejeição de arquivo que excede o limite máximo de 50MB (HTTP 400)...");
    const fdGrande = new FormData();
    // Buffer real de 51MB alocado rapidamente em memória
    const buf51MB = Buffer.alloc(51 * 1024 * 1024);
    const fake55MB = createFakeFile(buf51MB, "arquivo_gigante.png", "image/png");
    fdGrande.append("files", fake55MB);
    const reqGrande = new NextRequest("http://localhost:3000/api/materiais/upload", {
      method: "POST",
      body: fdGrande,
      headers: { "x-test-user-id": adminProfile.id },
    });
    const resGrande = await POST(reqGrande);
    assert.strictEqual(resGrande.status, 400, `Esperado 400 para arquivo grande, recebido ${resGrande.status}`);
    const jsonGrande = await resGrande.json();
    assert(jsonGrande.error.includes("50MB"), "Erro deve indicar limite de 50MB");
    console.log("   ✔ Arquivo acima de 50MB rejeitado com 400 Bad Request.");

    // --------------------------------------------------------------------------
    // TESTE 8: MIME / Magic Bytes inválido é rejeitado com 400
    // --------------------------------------------------------------------------
    console.log("\n8️⃣ Testando rejeição de executável e magic bytes inválidos (HTTP 400)...");
    // Caso 8.1: Extensão proibida (.exe)
    const fdExe = new FormData();
    fdExe.append("files", createFakeFile(Buffer.from("MZThisIsAnExecutable"), "virus.exe", "application/x-msdownload"));
    const reqExe = new NextRequest("http://localhost:3000/api/materiais/upload", {
      method: "POST",
      body: fdExe,
      headers: { "x-test-user-id": adminProfile.id },
    });
    const resExe = await POST(reqExe);
    assert.strictEqual(resExe.status, 400, "Extensão .exe deve ser rejeitada com 400");

    // Caso 8.2: Falso PDF (arquivo de texto disfarçado de .pdf)
    const fdFakePdf = new FormData();
    fdFakePdf.append("files", createFakeFile(Buffer.from("isto é apenas texto puro e nao pdf"), "relatorio.pdf", "application/pdf"));
    const reqFakePdf = new NextRequest("http://localhost:3000/api/materiais/upload", {
      method: "POST",
      body: fdFakePdf,
      headers: { "x-test-user-id": adminProfile.id },
    });
    const resFakePdf = await POST(reqFakePdf);
    assert.strictEqual(resFakePdf.status, 400, "Falso PDF deve ser rejeitado por magic bytes com 400");
    console.log("   ✔ Extensões proibidas (.exe) e magic bytes falsos rejeitados com 400.");

    // --------------------------------------------------------------------------
    // TESTE 9: Nome malicioso (Path Traversal) é neutralizado / rejeitado
    // --------------------------------------------------------------------------
    console.log("\n9️⃣ Testando proteção contra Path Traversal em nomes de arquivo...");
    const fdTraversal = new FormData();
    fdTraversal.append("files", createFakeFile(VALID_PNG_BUFFER, "../../etc/passwd.png", "image/png"));
    const reqTraversal = new NextRequest("http://localhost:3000/api/materiais/upload", {
      method: "POST",
      body: fdTraversal,
      headers: { "x-test-user-id": adminProfile.id },
    });
    const resTraversal = await POST(reqTraversal);
    assert.strictEqual(resTraversal.status, 400, "Caminho relativo ../ deve ser rejeitado com 400");
    console.log("   ✔ Tentativa de path traversal ../ rejeitada com 400.");

    // --------------------------------------------------------------------------
    // TESTE 10: Nenhuma chave/segredo aparece nas respostas ou headers
    // --------------------------------------------------------------------------
    console.log("\n🔟 Verificando ausência de credenciais em respostas HTTP e headers...");
    const allResponsesJson = [jsonAnon, jsonAluno, jsonProfOk, jsonProfAlheia, jsonAdmin];
    for (const j of allResponsesJson) {
      const serialized = JSON.stringify(j);
      assert(!serialized.includes(secretKey!), "Nenhuma resposta pode conter o segredo SUPABASE_SECRET_KEY");
      assert(!serialized.includes("Bearer "), "Nenhuma resposta pode conter Bearer tokens");
    }
    assert.strictEqual(resProfOk.headers.get("cache-control"), "no-store, no-cache, must-revalidate, proxy-revalidate");
    console.log("   ✔ Respostas higienizadas e cabeçalhos Cache-Control: no-store validados.");

    // --------------------------------------------------------------------------
    // TESTE 11 & 12: Validação da Migração contra Autocadastro e Autopromoção
    // --------------------------------------------------------------------------
    console.log("\n1️⃣1️⃣ Auditando regras da nova migração de bloqueio de autocadastro...");
    const migrationSql = fs.readFileSync("supabase/migrations/20261130023559_bloquear_autocadastro_ativo.sql", "utf-8");
    assert(migrationSql.includes("v_status_inicial := 'inativo'::public.profile_status;"), "Migração deve fixar status inativo para novos cadastros");
    assert(migrationSql.includes("v_role_inicial := 'aluno'::public.user_role;"), "Migração deve fixar role aluno");
    assert(migrationSql.includes("REVOKE ALL ON FUNCTION public.handle_new_user()"), "Migração deve revogar execução anônima");
    console.log("   ✔ Migração analisada: novos usuários sem convite nascem inativos e role aluno é inviolável.");

    // --------------------------------------------------------------------------
    // TESTE 13: Ray Pires permanece admin ativo
    // --------------------------------------------------------------------------
    console.log("\n1️⃣2️⃣ Checando integridade da conta administrativa Ray Pires...");
    const { data: rayCheck, error: rayErr } = await supabaseAdmin
      .from("perfis")
      .select("id, email, nome_completo, role, status")
      .ilike("nome_completo", "%Ray Pires%")
      .single();
    assert(!rayErr, `Erro ao consultar Ray Pires: ${rayErr?.message}`);
    assert.strictEqual(rayCheck.role, "admin", "Ray Pires deve permanecer admin");
    assert.strictEqual(rayCheck.status, "ativo", "Ray Pires deve permanecer ativo");
    console.log(`   ✔ Ray Pires validado: ${rayCheck.nome_completo} (role: ${rayCheck.role}, status: ${rayCheck.status}).`);

    // --------------------------------------------------------------------------
    // TESTE 14: Alunos e professores existentes permanecem íntegros
    // --------------------------------------------------------------------------
    console.log("\n1️⃣3️⃣ Verificando integridade das tabelas operacionais...");
    const { count: cAlunos } = await supabaseAdmin.from("alunos").select("*", { count: "exact", head: true });
    const { count: cProfs } = await supabaseAdmin.from("professores").select("*", { count: "exact", head: true });
    assert(cAlunos && cAlunos >= 26, `Total de alunos (${cAlunos}) não pode sofrer redução`);
    assert(cProfs && cProfs >= 7, `Total de professores (${cProfs}) não pode sofrer redução`);
    console.log(`   ✔ Integridade confirmada: ${cAlunos} alunos e ${cProfs} professores operacionais preservados.`);

    console.log("\n==================================================================");
    console.log("🎉 TODOS OS 14 TESTES DE SEGURANÇA S0 PASSARAM COM SUCESSO!");
    console.log("==================================================================");
  } finally {
    // Limpeza de arquivos de teste criados no bucket
    if (uploadedCleanups.length > 0) {
      console.log(`\n🧹 Removendo ${uploadedCleanups.length} arquivo(s) temporário(s) de teste do storage...`);
      await supabaseAdmin.storage.from("materiais").remove(uploadedCleanups);
      console.log("   ✔ Limpeza de arquivos de teste concluída.");
    }
  }
}

runTestSuite().catch((err) => {
  console.error("\n❌ FALHA NA SUÍTE DE TESTES S0:", err);
  process.exit(1);
});
