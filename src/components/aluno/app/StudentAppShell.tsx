"use client";

import React, { useRef, useState, useEffect } from "react";
import { usePathname } from "next/navigation";
import { UserIdentity } from "@/lib/auth/session";
import { StudentAppHeader } from "./StudentAppHeader";
import { StudentBottomNav } from "./StudentBottomNav";
import { StudentDesktopRail } from "./StudentDesktopRail";
import { StudentMoreSheet } from "./StudentMoreSheet";
import { MasterPanelSwitcher } from "@/components/layout/MasterPanelSwitcher";

interface StudentAppShellProps {
  identity: UserIdentity | null;
  children: React.ReactNode;
}

function checkIsFocusModeRoute(pathname: string): boolean {
  if (pathname.startsWith("/aluno/atividades/") && pathname.endsWith("/realizar")) {
    return true;
  }
  if (pathname.startsWith("/aluno/flashcards/") && pathname.endsWith("/estudar")) {
    return true;
  }
  if (/^\/aluno\/avaliacoes\/[^/]+$/.test(pathname)) {
    return true;
  }
  if (/^\/aluno\/self-presentation\/[^/]+$/.test(pathname)) {
    return true;
  }
  return false;
}

export function StudentAppShell({ identity, children }: StudentAppShellProps) {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);
  const mobileMoreTriggerRef = useRef<HTMLButtonElement>(null);
  const desktopMoreTriggerRef = useRef<HTMLButtonElement>(null);
  const [activeMoreSource, setActiveMoreSource] = useState<"mobile" | "desktop">("mobile");

  const isFocusMode = checkIsFocusModeRoute(pathname);
  const nomeAluno = identity?.nomeCompleto || "Aluno";

  useEffect(() => {
    setMoreOpen(false);
  }, [pathname]);

  const handleOpenMoreFromMobile = () => {
    setActiveMoreSource("mobile");
    setMoreOpen(true);
  };

  const handleOpenMoreFromDesktop = () => {
    setActiveMoreSource("desktop");
    setMoreOpen(true);
  };

  const isActivityWorkspace =
    pathname.startsWith("/aluno/atividades/") && pathname.endsWith("/realizar");

  if (isFocusMode) {
    return (
      <div className="min-h-screen bg-[#FAF9F5] text-[#07162F]">
        <main
          className={`mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6 pb-28 lg:pb-12 ${
            isActivityWorkspace ? "max-w-[1360px]" : "max-w-3xl"
          }`}
        >
          {children}
        </main>
        <MasterPanelSwitcher isMaster={identity?.isMaster} />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF9F5] text-[#07162F] lg:pl-20">
      <StudentDesktopRail
        onOpenMore={handleOpenMoreFromDesktop}
        moreOpen={moreOpen}
        moreTriggerRef={desktopMoreTriggerRef}
      />

      <StudentAppHeader identity={identity} />

      <main className="max-w-5xl mx-auto px-5 sm:px-6 lg:px-8 pt-2 pb-28 lg:pb-12">
        {children}
      </main>

      <StudentBottomNav
        onOpenMore={handleOpenMoreFromMobile}
        moreOpen={moreOpen}
        moreTriggerRef={mobileMoreTriggerRef}
      />

      <StudentMoreSheet
        isOpen={moreOpen}
        onClose={() => setMoreOpen(false)}
        nomeAluno={nomeAluno}
        emailAluno={identity?.email}
        triggerRef={
          activeMoreSource === "desktop" ? desktopMoreTriggerRef : mobileMoreTriggerRef
        }
      />

      <MasterPanelSwitcher isMaster={identity?.isMaster} />
    </div>
  );
}
