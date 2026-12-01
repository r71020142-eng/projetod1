"use client";

import React, { createContext, useContext, useState } from "react";
import { ProfessorSidebar } from "@/components/layout/ProfessorSidebar";
import { ProfessorHeader } from "@/components/layout/ProfessorHeader";
import { MasterPanelSwitcher } from "@/components/layout/MasterPanelSwitcher";
import { UserIdentity } from "@/lib/auth/session";

const ProfessorIdentityContext = createContext<UserIdentity | null>(null);

export function useProfessorIdentity(): UserIdentity | null {
  return useContext(ProfessorIdentityContext);
}

interface ProfessorLayoutClientProps {
  children: React.ReactNode;
  identity: UserIdentity;
}

export function ProfessorLayoutClient({
  children,
  identity,
}: ProfessorLayoutClientProps) {
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  return (
    <ProfessorIdentityContext.Provider value={identity}>
      <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex relative">
        {/* Acessibilidade: Pular para o conteúdo principal */}
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-lg focus:bg-indigo-600 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg focus:outline-hidden"
        >
          Pular para o conteúdo principal
        </a>

        {/* Sidebar do Professor: Fixa no Desktop / Drawer no Mobile */}
        <ProfessorSidebar
          isOpenMobile={isMobileMenuOpen}
          onCloseMobile={() => setIsMobileMenuOpen(false)}
        />

        {/* Área principal: margin-left compensando a sidebar no desktop */}
        <div className="flex-1 flex flex-col min-w-0 lg:pl-64">
          <ProfessorHeader
            userName={identity.nomeCompleto}
            userEmail={identity.email}
            userAvatar={identity.avatarUrl}
            userInitials={identity.initials}
            onToggleMobileMenu={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
          />

          <main
            id="main-content"
            tabIndex={-1}
            className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 py-6 sm:py-8 overflow-x-clip focus:outline-hidden"
          >
            <div className="max-w-7xl mx-auto min-w-0">{children}</div>
          </main>
        </div>

        {/* Seletor flutuante exclusivo para Usuário Mestre */}
        <MasterPanelSwitcher isMaster={identity.isMaster} />
      </div>
    </ProfessorIdentityContext.Provider>
  );
}
