import React from "react";
import { Manrope } from "next/font/google";
import { getServerIdentity } from "@/lib/auth/session";
import { redirect } from "next/navigation";
import { AlunoLayoutClient } from "./AlunoLayoutClient";

const manrope = Manrope({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-manrope",
  display: "swap",
});

/**
 * Layout do Aluno Server Component (SSR).
 *
 * Regras da Etapa 10.2B1:
 * - Em AUTH_MODE=supabase:
 *   - Obtém identidade estrita do Supabase.
 *   - Administrador ou Professor tentando acessar diretamente /aluno sem impersonação formal é bloqueado.
 *   - Aluno inativo ou bloqueado é bloqueado imediatamente.
 * - Em AUTH_MODE=demo: provê a identidade demonstrativa (Mariana Silva) com seletores de visão.
 */
export default async function AlunoLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const identity = await getServerIdentity("aluno");

  if (!identity) {
    redirect("/acesso-negado?motivo=perfil_inexistente");
  }

  if (identity.isRealAuth) {
    if (identity.status !== "ativo") {
      redirect(`/acesso-negado?motivo=${identity.status}`);
    }
    // Administrador ou professor tentando acessar o portal do aluno sem impersonação formal (exceto Usuário Mestre)
    if (identity.role !== "aluno" && !identity.isMaster) {
      redirect("/acesso-negado?motivo=permissao_insuficiente");
    }
  }

  return (
    <div className={`${manrope.variable} student-app min-h-screen`}>
      <AlunoLayoutClient identity={identity} isAuthTest={false}>
        {children}
      </AlunoLayoutClient>
    </div>
  );
}
