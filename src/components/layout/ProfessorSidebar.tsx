"use client";

import React from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  Home,
  Calendar,
  BookOpen,
  Users,
  FileText,
  CheckSquare,
  BarChart2,
  Video,
  User,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface ProfessorNavItem {
  title: string;
  href: string;
  icon: import("lucide-react").LucideIcon;
  exact?: boolean;
}

const PROFESSOR_NAV_ITEMS: ProfessorNavItem[] = [
  { title: "Visão Geral", href: "/professor", icon: Home, exact: true },
  { title: "Agenda", href: "/professor/agenda", icon: Calendar },
  { title: "Turmas", href: "/professor/turmas", icon: BookOpen },
  { title: "Alunos", href: "/professor/alunos", icon: Users },
  { title: "Materiais", href: "/professor/materiais", icon: FileText },
  { title: "Atividades", href: "/professor/atividades", icon: CheckSquare },
  { title: "Avaliações", href: "/professor/avaliacoes", icon: BarChart2 },
  { title: "Self Presentation", href: "/professor/self-presentation", icon: Video },
  { title: "Meu Perfil", href: "/professor/perfil", icon: User },
];

interface ProfessorSidebarProps {
  isOpenMobile: boolean;
  onCloseMobile: () => void;
}

export function ProfessorSidebar({
  isOpenMobile,
  onCloseMobile,
}: ProfessorSidebarProps) {
  const pathname = usePathname();

  const navContent = (
    <div className="flex h-full flex-col justify-between p-4 text-white bg-[#0A0724] border-r border-[#1E1B4B]">
      <div className="space-y-6">
        {/* Brand Header */}
        <div className="flex items-center justify-between px-2 pt-2">
          <Link href="/professor" className="flex items-center gap-2.5 group">
            <div className="w-8 h-8 rounded-lg bg-[#080a19] border border-amber-400/20 p-0.5 flex items-center justify-center shadow-md shrink-0">
              <Image
                src="/assets/logo/juno-logo.png"
                alt="Juno Academy"
                width={30}
                height={30}
                className="w-full h-full object-contain transform transition-transform group-hover:scale-105"
                priority
              />
            </div>
            <div className="flex flex-col">
              <div className="flex items-center gap-1.5 leading-none">
                <span className="font-extrabold tracking-tight text-white text-[15px]">
                  JUNO
                </span>
                <span className="text-[#818CF8] font-extrabold text-[15px]">
                  ACADEMY
                </span>
              </div>
              <span className="text-[9px] font-semibold text-[#EDB84E] tracking-[0.2em] uppercase mt-0.5">
                Portal do Professor
              </span>
            </div>
          </Link>

          <button
            onClick={onCloseMobile}
            className="rounded-xl p-1.5 text-slate-400 hover:bg-white/10 lg:hidden focus:outline-hidden focus:ring-2 focus:ring-[#818CF8]"
            aria-label="Fechar menu"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Navigation items */}
        <nav className="space-y-1" aria-label="Navegação do Professor">
          {PROFESSOR_NAV_ITEMS.map((item) => {
            const active = item.exact
              ? pathname === item.href
              : pathname === item.href || pathname.startsWith(item.href + "/");
            const Icon = item.icon;

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onCloseMobile}
                className={cn(
                  "group flex items-center justify-between rounded-xl px-4 py-2.5 text-sm font-medium transition-all duration-150 focus:outline-hidden focus:ring-2 focus:ring-[#818CF8]",
                  active
                    ? "bg-[#6366F1] text-white font-semibold shadow-md shadow-indigo-600/30"
                    : "text-slate-300 hover:bg-white/5 hover:text-white"
                )}
              >
                <div className="flex items-center gap-3.5">
                  <Icon
                    className={cn(
                      "h-5 w-5 transition-colors",
                      active ? "text-white" : "text-indigo-300/70 group-hover:text-white"
                    )}
                    aria-hidden="true"
                  />
                  <span>{item.title}</span>
                </div>
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Footer Info */}
      <div className="pt-4 border-t border-white/5 text-xs text-slate-400 px-2 flex items-center justify-between">
        <span className="text-slate-400 font-medium">Método Paulo</span>
        <span className="text-[#EDB84E] text-[10px] uppercase font-bold tracking-wider">Docência</span>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:z-30 lg:flex lg:w-64 lg:flex-col shadow-xl">
        {navContent}
      </aside>

      {/* Mobile Drawer Backdrop */}
      {isOpenMobile && (
        <div
          className="fixed inset-0 z-40 bg-black/60 backdrop-blur-xs lg:hidden transition-opacity"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      {/* Mobile Drawer */}
      <div
        className={cn(
          "fixed inset-y-0 left-0 z-50 w-72 bg-[#0A0724] shadow-2xl transition-transform duration-300 ease-in-out lg:hidden",
          isOpenMobile ? "translate-x-0" : "-translate-x-full"
        )}
        role="dialog"
        aria-modal="true"
        aria-label="Menu principal do professor"
      >
        {navContent}
      </div>
    </>
  );
}
