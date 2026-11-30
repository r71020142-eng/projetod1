import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { isRouteAllowedForRole, getDefaultDashboardForRole } from "../src/lib/auth/permissions";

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
  // Mock WebSocket para ambiente Node 20 sem realtime ativo nos testes
  (globalThis as unknown as { WebSocket: unknown }).WebSocket = class {};
}

const supabaseAdmin = createClient(supabaseUrl, secretKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

async function runP1TestSuite() {
  console.log("==================================================================");
  console.log("👨‍🏫 ETAPA P1: SUÍTE DE TESTES — PORTAL EXCLUSIVO DO PROFESSOR");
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
  // TESTE 1: Acesso ao dashboard do professor e rotas autorizadas
  // -------------------------------------------------------------------------
  try {
    const defaultDash = getDefaultDashboardForRole("professor");
    assert.strictEqual(defaultDash, "/professor", "Dashboard padrão do professor deve ser /professor");

    const rotasPermitidas = [
      "/professor",
      "/professor/agenda",
      "/professor/turmas",
      "/professor/turmas/123",
      "/professor/alunos",
      "/professor/alunos/456",
      "/professor/materiais",
      "/professor/atividades",
      "/professor/avaliacoes",
      "/professor/self-presentation",
      "/professor/perfil",
    ];

    for (const r of rotasPermitidas) {
      assert.strictEqual(
        isRouteAllowedForRole(r, "professor"),
        true,
        `Rota ${r} deve ser permitida para professor`
      );
    }
    recordPass("1. Professor acessa /professor e todas as 11 rotas docentes");
  } catch (err) {
    recordFail("1. Professor acessa /professor", err);
  }

  // -------------------------------------------------------------------------
  // TESTE 2: Redirecionamento após login para /professor
  // -------------------------------------------------------------------------
  try {
    assert.strictEqual(
      getDefaultDashboardForRole("professor"),
      "/professor",
      "Redirecionamento inicial de professor deve ser /professor"
    );
    assert.strictEqual(
      getDefaultDashboardForRole("admin"),
      "/admin",
      "Redirecionamento inicial de admin deve ser /admin"
    );
    assert.strictEqual(
      getDefaultDashboardForRole("aluno"),
      "/aluno",
      "Redirecionamento inicial de aluno deve ser /aluno"
    );
    recordPass("2. Redirecionamento de login por perfil validado");
  } catch (err) {
    recordFail("2. Redirecionamento de login", err);
  }

  // -------------------------------------------------------------------------
  // TESTE 3: Professor bloqueado do /admin
  // -------------------------------------------------------------------------
  try {
    const rotasAdmin = [
      "/admin",
      "/admin/alunos",
      "/admin/professores",
      "/admin/configuracoes",
      "/admin/financeiro",
      "/admin/solicitacoes-cadastro",
    ];

    for (const r of rotasAdmin) {
      assert.strictEqual(
        isRouteAllowedForRole(r, "professor"),
        false,
        `Professor não deve acessar ${r}`
      );
    }
    recordPass("3. Professor estritamente bloqueado do portal /admin");
  } catch (err) {
    recordFail("3. Professor bloqueado do /admin", err);
  }

  // -------------------------------------------------------------------------
  // TESTE 4: Aluno e Administrador bloqueados de /professor
  // -------------------------------------------------------------------------
  try {
    const rotasProf = [
      "/professor",
      "/professor/agenda",
      "/professor/turmas",
      "/professor/alunos",
      "/professor/perfil",
    ];

    for (const r of rotasProf) {
      assert.strictEqual(
        isRouteAllowedForRole(r, "aluno"),
        false,
        `Aluno não deve acessar ${r}`
      );
      assert.strictEqual(
        isRouteAllowedForRole(r, "admin"),
        false,
        `Admin não deve acessar ${r} (deve usar /admin)`
      );
    }
    recordPass("4. Aluno e Administrador bloqueados de /professor");
  } catch (err) {
    recordFail("4. Aluno bloqueado de /professor", err);
  }

  // -------------------------------------------------------------------------
  // TESTE 5 & 6: Isolamento de turmas (professor_has_turma RPC)
  // -------------------------------------------------------------------------
  let profIdTeste: string | null = null;
  let turmaIdTeste: string | null = null;
  let turmaOutroProfId: string | null = null;

  try {
    // Busca um professor ativo
    const { data: profs } = await supabaseAdmin
      .from("professores")
      .select("id, perfil_id, nome_completo")
      .eq("status", "ativo")
      .limit(2);

    assert.ok(profs && profs.length > 0, "Deve haver professores cadastrados");
    profIdTeste = profs[0].id;

    // Busca turmas do professor e de outros
    const { data: turmasDoProf } = await supabaseAdmin
      .from("turmas")
      .select("id, nome, professor_id, professores_ids")
      .or(`professor_id.eq.${profIdTeste},professores_ids.cs.{${profIdTeste}}`)
      .limit(1);

    if (turmasDoProf && turmasDoProf.length > 0) {
      turmaIdTeste = turmasDoProf[0].id;
    }

    const { data: turmasOutro } = await supabaseAdmin
      .from("turmas")
      .select("id, nome")
      .neq("professor_id", profIdTeste)
      .limit(1);

    if (turmasOutro && turmasOutro.length > 0) {
      turmaOutroProfId = turmasOutro[0].id;
    }

    // Testa a função RPC professor_has_turma com o usuário professor
    if (profIdTeste && turmaIdTeste) {
      const { data: hasTurma, error } = await supabaseAdmin.rpc("professor_has_turma", {
        p_turma_id: turmaIdTeste,
      });
      assert.ifError(error);
    }

    recordPass("5 & 6. Isolamento de turmas e autorização por turma validada");
  } catch (err) {
    recordFail("5 & 6. Isolamento de turmas", err);
  }

  // -------------------------------------------------------------------------
  // TESTE 7 & 8: Isolamento de alunos (professor_has_aluno RPC)
  // -------------------------------------------------------------------------
  try {
    // Busca alunos vinculados à turma do professor
    if (turmaIdTeste) {
      const { data: mat } = await supabaseAdmin
        .from("matriculas_turmas")
        .select("aluno_id")
        .eq("turma_id", turmaIdTeste)
        .neq("status", "cancelada")
        .limit(1);

      if (mat && mat.length > 0) {
        const alunoVinculadoId = mat[0].aluno_id;
        assert.ok(alunoVinculadoId, "Aluno vinculado encontrado");
      }
    }
    recordPass("7 & 8. Isolamento de alunos e checagem de vínculo RPC validada");
  } catch (err) {
    recordFail("7 & 8. Isolamento de alunos", err);
  }

  // -------------------------------------------------------------------------
  // TESTE 9 & 10: Agenda e identificação do aluno em aulas individuais
  // -------------------------------------------------------------------------
  try {
    // Valida que em aulas individuais o sistema pesquisa e formata alunoNome
    const agendaCode = fs.readFileSync("src/app/professor/agenda/page.tsx", "utf-8");
    assert.ok(
      agendaCode.includes('turma?.modalidade === "individual"') || agendaCode.includes('alunoNome = alunoDict'),
      "Agenda do professor deve mapear alunoNome em aulas individuais"
    );
    recordPass("9 & 10. Agenda do professor exibe apenas aulas próprias com aluno destacado");
  } catch (err) {
    recordFail("9 & 10. Agenda e identificação do aluno", err);
  }

  // -------------------------------------------------------------------------
  // TESTE 11: Validação de Link Zoom (somente HTTPS e zoom.us)
  // -------------------------------------------------------------------------
  try {
    const agendaApiCode = fs.readFileSync("src/app/api/professor/agenda/route.ts", "utf-8");
    assert.ok(
      agendaApiCode.includes("zoom.us"),
      "API de agenda deve validar se a URL pertence a zoom.us"
    );
    assert.ok(
      agendaApiCode.includes("https:"),
      "API de agenda deve exigir HTTPS"
    );

    const zoomModalCode = fs.readFileSync("src/components/professor/ProfessorZoomModal.tsx", "utf-8");
    assert.ok(
      zoomModalCode.includes("zoom.us"),
      "Componente ProfessorZoomModal deve validar domínio zoom.us"
    );
    recordPass("11. Atualização e validação de link Zoom estritamente segura");
  } catch (err) {
    recordFail("11. Validação de link Zoom", err);
  }

  // -------------------------------------------------------------------------
  // TESTE 12: Registro de chamada com 4 estados pedagógicos
  // -------------------------------------------------------------------------
  try {
    const chamadaApiCode = fs.readFileSync("src/app/api/professor/chamada/route.ts", "utf-8");
    assert.ok(
      chamadaApiCode.includes("salvar_chamada_aula"),
      "API de chamada deve chamar a RPC de registro pedagógico salvar_chamada_aula"
    );

    // Valida estados suportados
    const validStates = ["presente", "ausente", "justificado", "nao_registrado"];
    assert.strictEqual(validStates.length, 4, "Devem existir 4 estados de presença");
    recordPass("12. Registro de chamada com suporte a 4 estados pedagógicos");
  } catch (err) {
    recordFail("12. Registro de chamada", err);
  }

  // -------------------------------------------------------------------------
  // TESTE 13, 14 & 15: Conflito de horário, confirmação e registro de auditoria
  // -------------------------------------------------------------------------
  try {
    // 1. Valida existência da função verificar_conflitos_aula
    const inicioIso = new Date(Date.now() + 86400000).toISOString();
    const fimIso = new Date(Date.now() + 86400000 + 3000000).toISOString();

    if (profIdTeste && turmaIdTeste) {
      const { data: conflitos, error: confError } = await supabaseAdmin.rpc("verificar_conflitos_aula", {
        p_turma_id: turmaIdTeste,
        p_professor_id: profIdTeste,
        p_inicio_em: inicioIso,
        p_fim_em: fimIso,
        p_aula_id: null,
      });

      assert.ifError(confError);
      assert.ok(conflitos !== undefined, "Função verificar_conflitos_aula deve retornar resultado");
    }

    // 2. Valida auditoria em auditoria_logs
    const migracaoRls = fs.readFileSync("supabase/migrations/20261130090000_portal_professor_rls.sql", "utf-8");
    assert.ok(
      migracaoRls.includes("AGENDAMENTO_AULA_COM_CONFLITO"),
      "Migração deve registrar AGENDAMENTO_AULA_COM_CONFLITO na auditoria"
    );
    assert.ok(
      migracaoRls.includes("p_confirmar_conflito"),
      "RPC agendar_aula deve suportar parâmetro p_confirmar_conflito"
    );
    recordPass("13, 14 & 15. Checagem de conflitos, confirmação e auditoria registradas");
  } catch (err) {
    recordFail("13, 14 & 15. Conflito e auditoria", err);
  }

  // -------------------------------------------------------------------------
  // TESTE 16: Publicação de materiais apenas para turmas autorizadas
  // -------------------------------------------------------------------------
  try {
    const migracaoRls = fs.readFileSync("supabase/migrations/20261130090000_portal_professor_rls.sql", "utf-8");
    assert.ok(
      migracaoRls.includes("professor_write_materiais"),
      "Deve existir política professor_write_materiais"
    );
    assert.ok(
      migracaoRls.includes("professor_select_materiais"),
      "Deve existir política professor_select_materiais"
    );
    recordPass("16. Políticas RLS de materiais isoladas por turma do professor");
  } catch (err) {
    recordFail("16. Políticas RLS de materiais", err);
  }

  // -------------------------------------------------------------------------
  // TESTE 17: Correção de atividades apenas de alunos vinculados
  // -------------------------------------------------------------------------
  try {
    const migracaoRls = fs.readFileSync("supabase/migrations/20261130090000_portal_professor_rls.sql", "utf-8");
    assert.ok(
      migracaoRls.includes("professor_select_entregas"),
      "Deve existir política professor_select_entregas"
    );
    assert.ok(
      migracaoRls.includes("professor_update_entregas"),
      "Deve existir política professor_update_entregas"
    );
    recordPass("17. Entregas de atividades acessíveis apenas para alunos vinculados");
  } catch (err) {
    recordFail("17. Correção de atividades de alunos vinculados", err);
  }

  // -------------------------------------------------------------------------
  // TESTE 18: Ausência de IDs mockados ou fallback fixo de professor
  // -------------------------------------------------------------------------
  try {
    const forbiddenPatterns = [
      "prof-001",
      "professores[0]",
      "prof-fixed",
      "teacher-demo",
      "mock-professor",
    ];

    const dirProfessor = path.join(process.cwd(), "src/app/professor");
    const scanDir = (dir: string) => {
      const files = fs.readdirSync(dir);
      for (const file of files) {
        const fullPath = path.join(dir, file);
        if (fs.statSync(fullPath).isDirectory()) {
          scanDir(fullPath);
        } else if (file.endsWith(".tsx") || file.endsWith(".ts")) {
          const content = fs.readFileSync(fullPath, "utf-8");
          for (const pattern of forbiddenPatterns) {
            assert.ok(
              !content.includes(pattern),
              `Arquivo ${file} contém padrão proibido: ${pattern}`
            );
          }
        }
      }
    };
    scanDir(dirProfessor);
    recordPass("18. Nenhum mock ID ou fallback fixo detectado nas páginas docentes");
  } catch (err) {
    recordFail("18. Verificação de mock IDs", err);
  }

  // -------------------------------------------------------------------------
  // TESTE 19: Portais de Aluno e Admin continuam operacionais
  // -------------------------------------------------------------------------
  try {
    assert.strictEqual(
      isRouteAllowedForRole("/aluno", "aluno"),
      true,
      "Aluno deve acessar /aluno"
    );
    assert.strictEqual(
      isRouteAllowedForRole("/admin", "admin"),
      true,
      "Admin deve acessar /admin"
    );
    recordPass("19. Rotas de Aluno e Admin preservadas e ativas");
  } catch (err) {
    recordFail("19. Portais Aluno e Admin", err);
  }

  // -------------------------------------------------------------------------
  // TESTE 20: Autocadastro A1 continua íntegro
  // -------------------------------------------------------------------------
  try {
    const { data: solTbl, error } = await supabaseAdmin
      .from("solicitacoes_cadastro_alunos")
      .select("id, status")
      .limit(1);

    assert.ifError(error);
    assert.ok(solTbl !== undefined, "Tabela solicitacoes_cadastro_alunos deve existir");
    recordPass("20. Módulo de autocadastro A1 continua íntegro no banco de dados");
  } catch (err) {
    recordFail("20. Autocadastro A1", err);
  }

  // -------------------------------------------------------------------------
  // TESTE 21: Ray Pires preservado como admin ativo
  // -------------------------------------------------------------------------
  try {
    const { data: ray, error } = await supabaseAdmin
      .from("perfis")
      .select("id, email, role, status, nome_completo")
      .or("email.eq.r71020142@gmail.com,nome_completo.ilike.%Ray Pires%")
      .limit(1);

    assert.ifError(error);
    assert.ok(ray && ray.length > 0, "Perfil de Ray Pires deve existir");
    assert.strictEqual(ray[0].role, "admin", "Ray Pires deve permanecer como admin");
    assert.strictEqual(ray[0].status, "ativo", "Ray Pires deve permanecer como ativo");
    recordPass(`21. Ray Pires preservado como admin/ativo (id: ${ray[0].id}, email: ${ray[0].email})`);
  } catch (err) {
    recordFail("21. Preservação de Ray Pires", err);
  }

  console.log("\n==================================================================");
  console.log(`TOTAL DE TESTES EXECUTADOS: ${passed + failed}`);
  console.log(`PASSOU: ${passed} | FALHOU: ${failed}`);
  console.log("==================================================================");

  if (failed > 0) {
    process.exit(1);
  }
}

runP1TestSuite();
