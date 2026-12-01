"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ShieldCheck, GraduationCap, UserCheck, Crown } from "lucide-react";
import { cn } from "@/lib/utils";

interface MasterPanelSwitcherProps {
  isMaster?: boolean;
}

/**
 * Seletor flutuante exclusivo para contas com privilégio Mestre (is_master = true).
 * Permite alternar instantaneamente entre os painéis Admin, Professor e Aluno
 * com uma única sessão autenticada, sem alterar credenciais.
 */
export function MasterPanelSwitcher({ isMaster }: MasterPanelSwitcherProps) {
  const pathname = usePathname();

  if (!isMaster) {
    return null;
  }

  const isAdmin = pathname.startsWith("/admin");
  const isProfessor = pathname.startsWith("/professor");
  const isAluno = pathname.startsWith("/aluno");
  const isAlunoWithBottomNav =
    isAluno &&
    !(pathname.startsWith("/aluno/atividades/") && pathname.endsWith("/realizar")) &&
    !(pathname.startsWith("/aluno/flashcards/") && pathname.endsWith("/estudar"));

  return (
    <aside
      aria-label="Alternador de Painéis — Usuário Mestre"
      className={cn(
        "fixed right-4 z-50 flex items-center gap-2 rounded-full bg-slate-950/95 px-3 py-2 text-xs text-white shadow-2xl border border-amber-400/40 backdrop-blur-md",
        isAlunoWithBottomNav ? "bottom-[82px] lg:bottom-4" : "bottom-4"
      )}
    >
      <span className="flex items-center gap-1.5 font-semibold text-amber-400 pl-1">
        <Crown className="w-3.5 h-3.5 shrink-0" />
        <span className="hidden sm:inline">Mestre:</span>
      </span>

      <div className="flex items-center gap-1 rounded-full bg-slate-900 p-0.5 border border-slate-800">
        <Link
          href="/admin"
          className={cn(
            "flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors",
            isAdmin
              ? "bg-amber-500 text-slate-950 shadow-xs"
              : "text-slate-300 hover:text-white hover:bg-slate-800"
          )}
          title="Acessar Painel Administrativo"
        >
          <ShieldCheck className="w-3 h-3" />
          <span>Admin</span>
        </Link>

        <Link
          href="/professor"
          className={cn(
            "flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors",
            isProfessor
              ? "bg-indigo-500 text-white shadow-xs"
              : "text-slate-300 hover:text-white hover:bg-slate-800"
          )}
          title="Acessar Portal do Professor"
        >
          <GraduationCap className="w-3 h-3" />
          <span>Professor</span>
        </Link>

        <Link
          href="/aluno"
          className={cn(
            "flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors",
            isAluno
              ? "bg-emerald-500 text-slate-950 shadow-xs"
              : "text-slate-300 hover:text-white hover:bg-slate-800"
          )}
          title="Acessar Painel do Aluno"
        >
          <UserCheck className="w-3 h-3" />
          <span>Aluno</span>
        </Link>
      </div>
    </aside>
  );
}
