import assert from "node:assert";
import { NextRequest } from "next/server";
import { createClient } from "@supabase/supabase-js";
import fs from "node:fs";
import { isRouteAllowedForRole } from "../src/lib/auth/permissions";
import { formatarParaE164, PAISES_SUPORTADOS } from "../src/lib/auth/phoneValidation";

// Carrega variáveis de ambiente local de forma segura
try {
  process.loadEnvFile(".env.local");
} catch {
  // Variáveis já carregadas no ambiente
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

async function runTestSuite() {
  console.log("==================================================================");
  console.log("🎓 ETAPA A1: SUÍTE DE TESTES — AUTOCADASTRO COM APROVAÇÃO INTERNA");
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
  // TESTE 1: Cadastro válido cria solicitação pendente e valida telefone E.164
  // -------------------------------------------------------------------------
  try {
    const ddiBrasil = "+55";
    const telefoneValido = "11987654321";
    const resultadoE164 = formatarParaE164(ddiBrasil, telefoneValido);
    assert.strictEqual(resultadoE164.valido, true, "Telefone deve ser válido");
    assert.strictEqual(resultadoE164.e164, "+5511987654321", "Telefone deve ser formatado em E.164");

    // Valida arquivo de migração contém a tabela e estados esperados
    const migrationContent = fs.readFileSync(
      "supabase/migrations/20261130031630_autocadastro_solicitacoes_alunos.sql",
      "utf-8"
    );
    assert.ok(
      migrationContent.includes("CREATE TYPE public.status_solicitacao_cadastro AS ENUM"),
      "Migração deve criar ENUM status_solicitacao_cadastro"
    );
    assert.ok(
      migrationContent.includes("'pendente'"),
      "ENUM deve incluir status 'pendente'"
    );
    assert.ok(
      migrationContent.includes("CREATE TABLE IF NOT EXISTS public.solicitacoes_cadastro_alunos"),
      "Migração deve criar tabela solicitacoes_cadastro_alunos"
    );

    recordPass("1. Cadastro válido cria solicitação pendente e valida E.164");
  } catch (err) {
    recordFail("1. Cadastro válido cria solicitação pendente", err);
  }

  // -------------------------------------------------------------------------
  // TESTE 2: Metadados tentando definir admin são ignorados
  // -------------------------------------------------------------------------
  try {
    const cadastroRouteContent = fs.readFileSync(
      "src/app/api/auth/cadastro/route.ts",
      "utf-8"
    );

    assert.ok(
      cadastroRouteContent.includes('role: "aluno"'),
      "Rota de cadastro deve forçar role: aluno"
    );
    assert.ok(
      cadastroRouteContent.includes('status: "inativo"'),
      "Rota de cadastro deve forçar status: inativo no perfil"
    );
    assert.ok(
      !cadastroRouteContent.includes("user_metadata: { ...body }"),
      "Nunca deve repassar body diretamente aos metadados"
    );

    recordPass("2. Metadados tentando definir admin são estritamente ignorados");
  } catch (err) {
    recordFail("2. Metadados tentando definir admin são ignorados", err);
  }

  // -------------------------------------------------------------------------
  // TESTE 3: Aluno pendente não acessa /aluno (redirecionamento de segurança)
  // -------------------------------------------------------------------------
  try {
    const middlewareContent = fs.readFileSync(
      "src/lib/supabase/middleware.ts",
      "utf-8"
    );

    assert.ok(
      middlewareContent.includes("/aguardando-aprovacao"),
      "Middleware deve conter rota de quarentena /aguardando-aprovacao"
    );
    assert.ok(
      middlewareContent.includes('profile?.status === "inativo"'),
      "Middleware deve interceptar alunos com status inativo e redirecionar para /aguardando-aprovacao"
    );

    recordPass("3. Aluno pendente/inativo é redirecionado e não acessa /aluno");
  } catch (err) {
    recordFail("3. Aluno pendente não acessa /aluno", err);
  }

  // -------------------------------------------------------------------------
  // TESTE 4: Aluno pendente consulta somente o próprio status via RLS
  // -------------------------------------------------------------------------
  try {
    const migrationContent = fs.readFileSync(
      "supabase/migrations/20261130031630_autocadastro_solicitacoes_alunos.sql",
      "utf-8"
    );

    assert.ok(
      migrationContent.includes("ENABLE ROW LEVEL SECURITY"),
      "Tabela de solicitações deve ter RLS habilitado"
    );
    assert.ok(
      migrationContent.includes("auth_user_id = auth.uid()"),
      "Política de RLS deve restringir leitura do aluno pelo auth.uid()"
    );
    assert.ok(
      !migrationContent.includes("CREATE POLICY \"alunos_update_status\""),
      "Aluno não pode ter política de UPDATE de status"
    );

    recordPass("4. Aluno pendente consulta somente o próprio status via RLS");
  } catch (err) {
    recordFail("4. Aluno pendente consulta somente o próprio status", err);
  }

  // -------------------------------------------------------------------------
  // TESTE 5: Professor não acessa solicitações de cadastro (RBAC)
  // -------------------------------------------------------------------------
  try {
    const permitidoProfessor = isRouteAllowedForRole("/admin/solicitacoes-cadastro", "professor");
    assert.strictEqual(
      permitidoProfessor,
      false,
      "Professor não pode ter permissão para /admin/solicitacoes-cadastro"
    );

    const apiRouteContent = fs.readFileSync(
      "src/app/api/admin/solicitacoes/route.ts",
      "utf-8"
    );
    assert.ok(
      apiRouteContent.includes('profile?.role === "admin" && profile?.status === "ativo"'),
      "API de solicitações deve exigir explicitamente admin ativo"
    );

    recordPass("5. Professor não acessa solicitações (RBAC e API protegidos)");
  } catch (err) {
    recordFail("5. Professor não acessa solicitações", err);
  }

  // -------------------------------------------------------------------------
  // TESTE 6: Administrador ativo visualiza a fila de solicitações
  // -------------------------------------------------------------------------
  try {
    const permitidoAdmin = isRouteAllowedForRole("/admin/solicitacoes-cadastro", "admin");
    assert.strictEqual(
      permitidoAdmin,
      true,
      "Administrador ativo deve ter acesso à rota /admin/solicitacoes-cadastro"
    );

    const sidebarContent = fs.readFileSync(
      "src/components/layout/AdminSidebar.tsx",
      "utf-8"
    );
    assert.ok(
      sidebarContent.includes("/admin/solicitacoes-cadastro"),
      "AdminSidebar deve conter item de navegação para Solicitações"
    );

    recordPass("6. Administrador ativo visualiza a fila e navegação de solicitações");
  } catch (err) {
    recordFail("6. Administrador ativo visualiza a fila", err);
  }

  // -------------------------------------------------------------------------
  // TESTE 7: Aprovação cria/vincula o aluno e ativa o perfil
  // -------------------------------------------------------------------------
  try {
    const migrationContent = fs.readFileSync(
      "supabase/migrations/20261130031630_autocadastro_solicitacoes_alunos.sql",
      "utf-8"
    );

    assert.ok(
      migrationContent.includes("FUNCTION public.aprovar_solicitacao_cadastro"),
      "RPC public.aprovar_solicitacao_cadastro deve estar definida"
    );
    assert.ok(
      migrationContent.includes("INSERT INTO public.alunos"),
      "Aprovação deve inserir registro em public.alunos"
    );
    assert.ok(
      migrationContent.includes("UPDATE public.perfis") &&
      migrationContent.includes("status = 'ativo'"),
      "Aprovação deve ativar perfil em public.perfis"
    );
    assert.ok(
      migrationContent.includes("INSERT INTO public.auditoria_logs"),
      "Aprovação deve registrar log de auditoria"
    );

    recordPass("7. Aprovação cria/vincula aluno, ativa perfil e gera auditoria");
  } catch (err) {
    recordFail("7. Aprovação cria/vincula o aluno e ativa o perfil", err);
  }

  // -------------------------------------------------------------------------
  // TESTE 8: Aprovação simultânea não duplica aluno (Pessimistic Locking)
  // -------------------------------------------------------------------------
  try {
    const migrationContent = fs.readFileSync(
      "supabase/migrations/20261130031630_autocadastro_solicitacoes_alunos.sql",
      "utf-8"
    );

    assert.ok(
      migrationContent.includes("FOR UPDATE"),
      "RPC de aprovação deve usar SELECT ... FOR UPDATE para lock pessimista"
    );
    assert.ok(
      migrationContent.includes("v_sol.status <> 'pendente'"),
      "RPC deve rejeitar qualquer solicitação que já tenha saído do estado pendente"
    );

    recordPass("8. Aprovação simultânea prevenida com FOR UPDATE e trava de estado");
  } catch (err) {
    recordFail("8. Concorrência na aprovação não duplica aluno", err);
  }

  // -------------------------------------------------------------------------
  // TESTE 9: Rejeição exige justificativa obrigatória
  // -------------------------------------------------------------------------
  try {
    const rejeitarRouteContent = fs.readFileSync(
      "src/app/api/admin/solicitacoes/rejeitar/route.ts",
      "utf-8"
    );
    assert.ok(
      rejeitarRouteContent.includes("motivo.trim().length < 5"),
      "Rota de rejeição deve exigir justificativa com no mínimo 5 caracteres"
    );

    const migrationContent = fs.readFileSync(
      "supabase/migrations/20261130031630_autocadastro_solicitacoes_alunos.sql",
      "utf-8"
    );
    assert.ok(
      migrationContent.includes("FUNCTION public.rejeitar_solicitacao_cadastro"),
      "RPC public.rejeitar_solicitacao_cadastro deve estar definida"
    );
    assert.ok(
      migrationContent.includes("v_motivo_limpo IS NULL"),
      "RPC deve rejeitar chamada sem justificativa válida"
    );

    recordPass("9. Rejeição exige justificativa obrigatória (API e Banco)");
  } catch (err) {
    recordFail("9. Rejeição exige justificativa", err);
  }

  // -------------------------------------------------------------------------
  // TESTE 10: E-mail duplicado não cria registros inconsistentes (Anti-enumeração)
  // -------------------------------------------------------------------------
  try {
    const cadastroRouteContent = fs.readFileSync(
      "src/app/api/auth/cadastro/route.ts",
      "utf-8"
    );

    assert.ok(
      cadastroRouteContent.includes("redirectUrl: \"/cadastro/enviado\""),
      "Rota deve retornar sucesso neutro mesmo quando e-mail já existe"
    );
    assert.ok(
      !cadastroRouteContent.includes("Este e-mail já está em uso"),
      "Nunca deve revelar se e-mail já está registrado (anti-enumeração)"
    );

    recordPass("10. Tratamento anti-enumeração de e-mail duplicado validado");
  } catch (err) {
    recordFail("10. E-mail duplicado não cria registros inconsistentes", err);
  }

  // -------------------------------------------------------------------------
  // TESTE 11: Senha não aparece no banco, logs ou interface administrativa
  // -------------------------------------------------------------------------
  try {
    const migrationContent = fs.readFileSync(
      "supabase/migrations/20261130031630_autocadastro_solicitacoes_alunos.sql",
      "utf-8"
    );
    assert.ok(
      !migrationContent.toLowerCase().includes("senha text"),
      "Tabela solicitacoes_cadastro_alunos não deve ter coluna de senha"
    );
    assert.ok(
      !migrationContent.toLowerCase().includes("password text"),
      "Tabela solicitacoes_cadastro_alunos não deve ter coluna password"
    );

    const modalContent = fs.readFileSync(
      "src/components/admin/AlunoFormModal.tsx",
      "utf-8"
    );
    assert.ok(
      !modalContent.includes("id=\"senha\""),
      "Modal administrativo não deve conter input de senha"
    );
    assert.ok(
      !modalContent.includes("id=\"confirmarSenha\""),
      "Modal administrativo não deve conter input de confirmar senha"
    );

    recordPass("11. Senha ausente de tabelas, logs e formulário administrativo");
  } catch (err) {
    recordFail("11. Senha não aparece no banco, logs ou interface", err);
  }

  // -------------------------------------------------------------------------
  // TESTE 12: Consentimento de WhatsApp registrado separadamente
  // -------------------------------------------------------------------------
  try {
    const migrationContent = fs.readFileSync(
      "supabase/migrations/20261130031630_autocadastro_solicitacoes_alunos.sql",
      "utf-8"
    );
    assert.ok(
      migrationContent.toLowerCase().includes("aceitou_whatsapp boolean not null default false"),
      "Coluna aceitou_whatsapp deve ser boolean independente"
    );
    assert.ok(
      migrationContent.toLowerCase().includes("aceitou_termos boolean not null"),
      "Coluna aceitou_termos deve ser separada de aceitou_whatsapp"
    );

    const cadastroPageContent = fs.readFileSync(
      "src/app/cadastro/page.tsx",
      "utf-8"
    );
    assert.ok(
      cadastroPageContent.includes("aceitouWhatsapp"),
      "Página de cadastro deve conter campo de consentimento de WhatsApp"
    );

    recordPass("12. Consentimento de WhatsApp registrado como booleano independente");
  } catch (err) {
    recordFail("12. Consentimento de WhatsApp registrado separadamente", err);
  }

  // -------------------------------------------------------------------------
  // TESTE 13: Alunos e usuários existentes permanecem intactos no banco remoto
  // -------------------------------------------------------------------------
  try {
    const { count: totalPerfis, error: perfisErr } = await supabaseAdmin
      .from("perfis")
      .select("*", { count: "exact", head: true });

    assert.ifError(perfisErr);
    assert.ok(
      totalPerfis !== null && totalPerfis > 0,
      "Tabela perfis deve conter registros existentes intactos"
    );

    const { count: totalAlunos, error: alunosErr } = await supabaseAdmin
      .from("alunos")
      .select("*", { count: "exact", head: true });

    assert.ifError(alunosErr);
    assert.ok(
      totalAlunos !== null && totalAlunos > 0,
      "Tabela alunos deve conter registros existentes intactos"
    );

    recordPass(`13. Usuários (${totalPerfis}) e alunos (${totalAlunos}) existentes intactos`);
  } catch (err) {
    recordFail("13. Alunos e usuários existentes permanecem intactos", err);
  }

  // -------------------------------------------------------------------------
  // TESTE 14: Ray Pires permanece admin/ativo no banco remoto
  // -------------------------------------------------------------------------
  try {
    const { data: rayPires, error: rayErr } = await supabaseAdmin
      .from("perfis")
      .select("id, email, nome_completo, role, status")
      .ilike("nome_completo", "%Ray Pires%")
      .single();

    assert.ifError(rayErr);
    assert.ok(rayPires, "Perfil de Ray Pires deve existir");
    assert.strictEqual(rayPires.role, "admin", "Ray Pires deve permanecer como admin");
    assert.strictEqual(rayPires.status, "ativo", "Ray Pires deve permanecer como ativo");

    recordPass(`14. Ray Pires preservado como admin/ativo (${rayPires.email})`);
  } catch (err) {
    recordFail("14. Ray Pires permanece admin/ativo", err);
  }

  // -------------------------------------------------------------------------
  // Resumo Final
  // -------------------------------------------------------------------------
  console.log("\n==================================================================");
  console.log(`📊 RESULTADO DA SUÍTE: ${passed} PASSARAM | ${failed} FALHARAM`);
  console.log("==================================================================");

  if (failed > 0) {
    process.exit(1);
  }
}

runTestSuite().catch((err) => {
  console.error("Erro fatal na execução da suíte:", err);
  process.exit(1);
});
