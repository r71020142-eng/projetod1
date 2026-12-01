"use client";

import React, { createContext, useContext } from "react";
import { UserIdentity } from "@/lib/auth/session";
import { StudentAppShell } from "@/components/aluno/app/StudentAppShell";

interface AlunoIdentityContextValue {
  identity: UserIdentity | null;
  isAuthTest: boolean;
}

const AlunoIdentityContext = createContext<AlunoIdentityContextValue>({
  identity: null,
  isAuthTest: false,
});

export function useAlunoIdentity(): UserIdentity | null {
  return useContext(AlunoIdentityContext).identity;
}

interface AlunoLayoutClientProps {
  identity: UserIdentity | null;
  isAuthTest?: boolean;
  children: React.ReactNode;
}

export function AlunoLayoutClient({
  identity,
  isAuthTest = false,
  children,
}: AlunoLayoutClientProps) {
  return (
    <AlunoIdentityContext.Provider value={{ identity, isAuthTest }}>
      <StudentAppShell identity={identity}>{children}</StudentAppShell>
    </AlunoIdentityContext.Provider>
  );
}
