"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Route, BookOpen, PlaySquare, LayoutGrid } from "lucide-react";
import { cn } from "@/lib/utils";

interface StudentBottomNavProps {
  onOpenMore: () => void;
  moreOpen: boolean;
  moreTriggerRef: React.RefObject<HTMLButtonElement>;
}

const SECONDARY_ROUTES = [
  "/aluno/conversacao",
  "/aluno/materiais",
  "/aluno/avaliacoes",
  "/aluno/self-presentation",
  "/aluno/comunidade",
  "/aluno/conquistas",
  "/aluno/perfil",
];

export function StudentBottomNav({
  onOpenMore,
  moreOpen,
  moreTriggerRef,
}: StudentBottomNavProps) {
  const pathname = usePathname();

  const isHome = pathname === "/aluno";
  const isJornada = pathname.startsWith("/aluno/jornada");
  const isPraticar =
    pathname.startsWith("/aluno/praticar") ||
    pathname.startsWith("/aluno/atividades") ||
    pathname.startsWith("/aluno/flashcards") ||
    pathname.startsWith("/aluno/exercicios");
  const isAulas = pathname.startsWith("/aluno/aulas");
  const isMoreRoute =
    moreOpen || SECONDARY_ROUTES.some((route) => pathname.startsWith(route));

  return (
    <nav
      aria-label="Navegação principal do aplicativo"
      className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E7E4DD] student-bottom-nav-shadow pwa-safe-bottom"
    >
      <div className="max-w-2xl mx-auto px-2 h-[68px] grid grid-cols-5 items-center">
        {/* 1. Início */}
        <Link
          href="/aluno"
          aria-current={isHome ? "page" : undefined}
          className={cn(
            "min-h-[48px] flex flex-col items-center justify-center gap-1 rounded-2xl text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6038E8]",
            isHome ? "text-[#6038E8]" : "text-[#667085] hover:text-[#07162F]"
          )}
        >
          <Home className="w-[22px] h-[22px]" strokeWidth={isHome ? 2.1 : 1.75} aria-hidden="true" />
          <span>Início</span>
        </Link>

        {/* 2. Jornada */}
        <Link
          href="/aluno/jornada"
          aria-current={isJornada ? "page" : undefined}
          className={cn(
            "min-h-[48px] flex flex-col items-center justify-center gap-1 rounded-2xl text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6038E8]",
            isJornada ? "text-[#6038E8]" : "text-[#667085] hover:text-[#07162F]"
          )}
        >
          <Route className="w-[22px] h-[22px]" strokeWidth={isJornada ? 2.1 : 1.75} aria-hidden="true" />
          <span>Jornada</span>
        </Link>

        {/* 3. Praticar (centro levemente elevado sem ícones de IA/brilhos) */}
        <Link
          href="/aluno/praticar"
          aria-current={isPraticar ? "page" : undefined}
          className="flex flex-col items-center justify-center -mt-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6038E8] rounded-2xl"
        >
          <span
            className={cn(
              "w-12 h-12 rounded-full flex items-center justify-center shadow-[0_8px_20px_rgba(96,56,232,0.34)] transition-transform active:scale-95",
              isPraticar
                ? "bg-[#4F2AD1] text-white ring-4 ring-[#EEE9FF]"
                : "bg-[#6038E8] text-white hover:bg-[#7047F5]"
            )}
          >
            <BookOpen className="w-[22px] h-[22px]" strokeWidth={1.9} aria-hidden="true" />
          </span>
          <span
            className={cn(
              "mt-1 text-[11px] font-bold leading-none",
              isPraticar ? "text-[#6038E8]" : "text-[#667085]"
            )}
          >
            Praticar
          </span>
        </Link>

        {/* 4. Aulas */}
        <Link
          href="/aluno/aulas"
          aria-current={isAulas ? "page" : undefined}
          className={cn(
            "min-h-[48px] flex flex-col items-center justify-center gap-1 rounded-2xl text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6038E8]",
            isAulas ? "text-[#6038E8]" : "text-[#667085] hover:text-[#07162F]"
          )}
        >
          <PlaySquare className="w-[22px] h-[22px]" strokeWidth={isAulas ? 2.1 : 1.75} aria-hidden="true" />
          <span>Aulas</span>
        </Link>

        {/* 5. Mais (Bottom Sheet) */}
        <button
          ref={moreTriggerRef}
          type="button"
          onClick={onOpenMore}
          aria-expanded={moreOpen}
          aria-haspopup="dialog"
          className={cn(
            "min-h-[48px] flex flex-col items-center justify-center gap-1 rounded-2xl text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6038E8]",
            isMoreRoute ? "text-[#6038E8]" : "text-[#667085] hover:text-[#07162F]"
          )}
        >
          <LayoutGrid className="w-[22px] h-[22px]" strokeWidth={isMoreRoute ? 2.1 : 1.75} aria-hidden="true" />
          <span>Mais</span>
        </button>
      </div>
    </nav>
  );
}
