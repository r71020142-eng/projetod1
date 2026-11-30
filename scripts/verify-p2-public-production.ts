import assert from "node:assert";

const BASE_URL = process.env.PUBLIC_PROD_URL || "https://demonstrativo-mtd.vercel.app";

async function verifyPublicProduction() {
  console.log("==================================================================");
  console.log("🚀 VALIDAÇÃO PÚBLICA EM PRODUÇÃO — ETAPA P2 (AVALIAÇÃO PÓS-AULA)");
  console.log(`URL Alvo: ${BASE_URL}`);
  console.log("==================================================================\n");

  const routes = [
    { path: "/", expectedStatus: [200, 307, 308], desc: "Homepage / Redirecionamento Inicial" },
    { path: "/login", expectedStatus: [200], desc: "Login Público" },
    { path: "/cadastro", expectedStatus: [200], desc: "Autocadastro Público A1" },
    { path: "/aluno", expectedStatus: [200, 307], desc: "Dashboard do Aluno (Card Pós-Aula)" },
    { path: "/aluno/aulas", expectedStatus: [200, 307], desc: "Aulas do Aluno (Badges e Modal P2)" },
    { path: "/professor", expectedStatus: [200, 307], desc: "Portal do Professor (Etapa P1)" },
    { path: "/professor/avaliacoes", expectedStatus: [200, 307], desc: "Avaliações Anônimas do Professor (Etapa P2)" },
    { path: "/admin/avaliacoes-aulas", expectedStatus: [200, 307], desc: "Painel Administrativo de Avaliações (Etapa P2)" },
    { path: "/api/professor/avaliacoes", expectedStatus: [401], desc: "API Professor Avaliações (Protegida)" },
    { path: "/api/admin/avaliacoes-aulas", expectedStatus: [403, 401], desc: "API Admin Avaliações Aulas (Protegida)" },
  ];

  let passed = 0;
  let failed = 0;

  for (const route of routes) {
    const url = `${BASE_URL}${route.path}`;
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": "MTD-P2-Live-Verification" },
        redirect: "manual",
      });

      const ok = route.expectedStatus.includes(res.status);
      if (ok) {
        passed++;
        console.log(`✅ [${res.status}] ${route.path.padEnd(32)} — ${route.desc}`);
      } else {
        failed++;
        console.error(`❌ [${res.status}] ${route.path.padEnd(32)} — Esperado: ${route.expectedStatus.join(", ")}`);
      }
    } catch (err: unknown) {
      failed++;
      console.error(`❌ [ERRO] ${route.path.padEnd(32)} — ${err instanceof Error ? err.message : err}`);
    }
  }

  console.log("\n==================================================================");
  console.log(`📊 HOMOLOGAÇÃO PÚBLICA: ${passed} OK | ${failed} FALHAS`);
  console.log("==================================================================\n");

  if (failed > 0) {
    process.exit(1);
  }
}

verifyPublicProduction().catch((err) => {
  console.error("Erro fatal na verificação pública:", err);
  process.exit(1);
});
