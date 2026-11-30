import React from "react";
import { getServerIdentity } from "@/lib/auth/session";
import { redirect } from "next/navigation";
import { ProfessorLayoutClient } from "./ProfessorLayoutClient";

export const metadata = {
  title: "Portal do Professor | Juno Academy",
  description: "Painel exclusivo do corpo docente da Juno Academy",
};

export default async function ProfessorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const identity = await getServerIdentity("professor");

  // Se não houver sessão autenticada, redireciona para login com o next=/professor
  if (!identity) {
    redirect("/login?next=/professor");
  }

  // Bloqueio rigoroso de contas inativas ou bloqueadas
  if (identity.isRealAuth && identity.status !== "ativo") {
    if (identity.status === "inativo") {
      redirect("/aguardando-aprovacao");
    }
    redirect(`/acesso-negado?motivo=${identity.status}`);
  }

  // Validação estrita de autorização: apenas professores ativos têm acesso a /professor/*
  // Administradores e alunos não devem acessar o portal do professor
  if (identity.isRealAuth && identity.role !== "professor") {
    redirect("/acesso-negado?motivo=permissao_insuficiente");
  }

  return (
    <ProfessorLayoutClient identity={identity}>
      {children}
    </ProfessorLayoutClient>
  );
}
