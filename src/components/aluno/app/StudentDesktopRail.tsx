"use client";

import React from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { Home, Route, BookOpen, PlaySquare, MessagesSquare, LayoutGrid, LogOut } from "lucide-react";
import { cn } from "@/lib/utils";

interface StudentDesktopRailProps {
  onOpenMore: () => void;
  moreOpen: boolean;
  moreTriggerRef: React.RefObject<HTMLButtonElement>;
}

const SECONDARY_ROUTES = [
  "/aluno/materiais",
  "/aluno/avaliacoes",
  "/aluno/self-presentation",
  "/aluno/comunidade",
  "/aluno/conquistas",
  "/aluno/perfil",
];

export function StudentDesktopRail({
  onOpenMore,
  moreOpen,
  moreTriggerRef,
}: StudentDesktopRailProps) {
  const pathname = usePathname();

  const isHome = pathname === "/aluno";
  const isJornada = pathname.startsWith("/aluno/jornada");
  const isPraticar =
    pathname.startsWith("/aluno/praticar") ||
    pathname.startsWith("/aluno/atividades") ||
    pathname.startsWith("/aluno/flashcards") ||
    pathname.startsWith("/aluno/exercicios");
  const isConversacao = pathname.startsWith("/aluno/conversacao");
  const isAulas = pathname.startsWith("/aluno/aulas");
  const isMoreRoute =
    moreOpen || SECONDARY_ROUTES.some((route) => pathname.startsWith(route));

  const navItems = [
    { href: "/aluno", label: "Início", icon: Home, active: isHome },
    { href: "/aluno/jornada", label: "Jornada", icon: Route, active: isJornada },
    { href: "/aluno/praticar", label: "Praticar", icon: BookOpen, active: isPraticar },
    { href: "/aluno/conversacao", label: "Conversação", icon: MessagesSquare, active: isConversacao },
    { href: "/aluno/aulas", label: "Aulas", icon: PlaySquare, active: isAulas },
  ];

  return (
    <aside
      aria-label="Navegação lateral do aluno"
      className="hidden lg:flex lg:flex-col lg:items-center lg:justify-between lg:w-20 lg:fixed lg:inset-y-0 lg:left-0 z-40 bg-[#07162F] text-white py-5 border-r border-[#0B2146]"
    >
      {/* Topo: Logo Juno */}
      <Link
        href="/aluno"
        aria-label="Juno Academy — Início"
        className="w-12 h-12 rounded-2xl bg-[#0B2146] border border-[#D5A52E]/35 flex items-center justify-center overflow-hidden shadow-md hover:scale-105 transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D5A52E]"
      >
        <Image
          src="/assets/logo/juno-icon.png"
          alt="Juno Academy"
          width={48}
          height={48}
          className="w-12 h-12 object-cover"
        />
      </Link>

      {/* Centro: Itens principais */}
      <nav aria-label="Atalhos principais" className="flex flex-col items-center gap-2.5 w-full px-2">
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={item.active ? "page" : undefined}
              className={cn(
                "w-full min-h-[54px] rounded-2xl flex flex-col items-center justify-center gap-1 px-1 text-[10px] font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D5A52E]",
                item.active
                  ? "bg-[#6038E8] text-white shadow-md"
                  : "text-white/70 hover:text-white hover:bg-[#0B2146]"
              )}
            >
              <Icon className="w-[22px] h-[22px]" strokeWidth={1.75} aria-hidden="true" />
              <span>{item.label}</span>
            </Link>
          );
        })}

        <button
          ref={moreTriggerRef}
          type="button"
          onClick={onOpenMore}
          aria-expanded={moreOpen}
          aria-haspopup="dialog"
          className={cn(
            "w-full min-h-[54px] rounded-2xl flex flex-col items-center justify-center gap-1 px-1 text-[10px] font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D5A52E]",
            isMoreRoute
              ? "bg-[#6038E8] text-white shadow-md"
              : "text-white/70 hover:text-white hover:bg-[#0B2146]"
          )}
        >
          <LayoutGrid className="w-[22px] h-[22px]" strokeWidth={1.75} aria-hidden="true" />
          <span>Mais</span>
        </button>
      </nav>

      {/* Rodapé: Sair */}
      <form action="/api/auth/logout" method="POST">
        <button
          type="submit"
          aria-label="Sair da conta"
          title="Sair da conta"
          className="w-12 h-12 rounded-2xl flex items-center justify-center text-white/65 hover:text-white hover:bg-[#0B2146] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D5A52E]"
        >
          <LogOut className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
        </button>
      </form>
    </aside>
  );
}
