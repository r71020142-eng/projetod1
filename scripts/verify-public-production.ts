import assert from "node:assert";

const PROD_URL = "https://demonstrativo-mtd.vercel.app";

async function verifyPublicRoutes() {
  console.log("==================================================================");
  console.log("🌐 VERIFICAÇÃO PÚBLICA DO DEPLOYMENT DE PRODUÇÃO (VERCEL)");
  console.log(`🎯 URL: ${PROD_URL}`);
  console.log("==================================================================\n");

  const routesToCheck = [
    { path: "/", expectedStatus: 200, desc: "Página inicial" },
    { path: "/login", expectedStatus: 200, desc: "Tela de Login" },
    { path: "/cadastro", expectedStatus: 200, desc: "Tela de Autocadastro A1" },
    { path: "/aguardando-aprovacao", expectedStatus: 200, desc: "Tela de Aguardando Aprovação A1" },
    { path: "/professor", expectedStatus: 307, desc: "Dashboard do Professor (protegido por middleware)" },
    { path: "/professor/agenda", expectedStatus: 307, desc: "Agenda do Professor (protegido por middleware)" },
    { path: "/professor/turmas", expectedStatus: 307, desc: "Turmas do Professor (protegido por middleware)" },
    { path: "/professor/alunos", expectedStatus: 307, desc: "Alunos do Professor (protegido por middleware)" },
    { path: "/professor/materiais", expectedStatus: 307, desc: "Materiais do Professor (protegido por middleware)" },
    { path: "/professor/atividades", expectedStatus: 307, desc: "Atividades do Professor (protegido por middleware)" },
    { path: "/professor/avaliacoes", expectedStatus: 307, desc: "Avaliações do Professor (protegido por middleware)" },
    { path: "/professor/self-presentation", expectedStatus: 307, desc: "Self Presentation do Professor (protegido por middleware)" },
    { path: "/professor/perfil", expectedStatus: 307, desc: "Perfil do Professor (protegido por middleware)" },
    { path: "/api/professor/agenda", method: "POST", expectedStatus: 401, desc: "API Agenda do Professor (requer auth)" },
    { path: "/api/professor/chamada", method: "POST", expectedStatus: 401, desc: "API Chamada do Professor (requer auth)" },
    { path: "/api/professor/perfil", method: "GET", expectedStatus: 401, desc: "API Perfil do Professor (requer auth)" },
  ];

  let success = 0;
  let fail = 0;

  for (const r of routesToCheck) {
    try {
      const res = await fetch(`${PROD_URL}${r.path}`, {
        method: r.method || "GET",
        headers: r.method === "POST" ? { "Content-Type": "application/json" } : undefined,
        body: r.method === "POST" ? "{}" : undefined,
        redirect: "manual",
      });

      if (res.status === r.expectedStatus) {
        success++;
        console.log(`✅ [${res.status}] ${r.path} — ${r.desc}`);
        if (r.expectedStatus === 307) {
          const loc = res.headers.get("location");
          console.log(`      ↳ Redirecionamento correto: ${loc}`);
        }
      } else {
        fail++;
        console.error(`❌ [${res.status} (esperado ${r.expectedStatus})] ${r.path} — ${r.desc}`);
      }
    } catch (err) {
      fail++;
      console.error(`❌ [FALHA DE REDE] ${r.path}:`, err instanceof Error ? err.message : err);
    }
  }

  console.log("\n==================================================================");
  console.log(`TOTAL DE ROTAS TESTADAS: ${success + fail}`);
  console.log(`SUCESSO: ${success} | FALHA: ${fail}`);
  console.log("==================================================================");

  if (fail > 0) {
    process.exit(1);
  }
}

verifyPublicRoutes();
