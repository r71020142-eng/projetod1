"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { ArrowLeft, Bell } from "lucide-react";
import { NotificacoesDrawer } from "@/components/notificacoes/NotificacoesDrawer";
import { gamificacaoRepository } from "@/data/api";
import { UserIdentity } from "@/lib/auth/session";

interface StudentAppHeaderProps {
  identity: UserIdentity | null;
}

const TAB_ROOTS = new Set([
  "/aluno",
  "/aluno/jornada",
  "/aluno/praticar",
  "/aluno/aulas",
]);

function resolveInnerTitle(pathname: string): string {
  if (pathname.startsWith("/aluno/atividades")) return "Atividades";
  if (pathname.startsWith("/aluno/flashcards")) return "Flashcards";
  if (pathname.startsWith("/aluno/conversacao")) return "Conversação";
  if (pathname.startsWith("/aluno/avaliacoes")) return "Avaliações";
  if (pathname.startsWith("/aluno/self-presentation")) return "Self Presentation";
  if (pathname.startsWith("/aluno/materiais")) return "Materiais";
  if (pathname.startsWith("/aluno/comunidade")) return "Comunidade";
  if (pathname.startsWith("/aluno/conquistas")) return "Conquistas";
  if (pathname.startsWith("/aluno/perfil")) return "Perfil";
  if (pathname.startsWith("/aluno/exercicios")) return "Exercícios";
  return "Juno Academy";
}

function resolveBackHref(pathname: string): string {
  if (pathname === "/aluno/atividades") return "/aluno/praticar";
  if (pathname.startsWith("/aluno/atividades/")) return "/aluno/atividades";
  if (pathname === "/aluno/flashcards") return "/aluno/praticar";
  if (pathname.startsWith("/aluno/flashcards/")) return "/aluno/flashcards";
  if (pathname === "/aluno/conversacao") return "/aluno/praticar";
  if (pathname.startsWith("/aluno/conversacao/")) return "/aluno/conversacao";
  if (pathname === "/aluno/avaliacoes") return "/aluno/praticar";
  if (pathname.startsWith("/aluno/avaliacoes/")) return "/aluno/avaliacoes";
  if (pathname === "/aluno/self-presentation") return "/aluno/praticar";
  if (pathname.startsWith("/aluno/self-presentation/")) return "/aluno/self-presentation";
  if (pathname.startsWith("/aluno/exercicios")) return "/aluno/praticar";
  if (pathname.startsWith("/aluno/materiais/")) return "/aluno/materiais";
  if (pathname.startsWith("/aluno/comunidade/")) return "/aluno/comunidade";
  if (pathname.startsWith("/aluno/conquistas/")) return "/aluno/conquistas";
  return "/aluno";
}

export function StudentAppHeader({ identity }: StudentAppHeaderProps) {
  const pathname = usePathname();
  const [notifOpen, setNotifOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  const alunoId = identity?.isRealAuth
    ? identity.alunoId || identity.id
    : identity?.alunoId || "alu-001";
  const nomeAluno = identity?.nomeCompleto || "Aluno";

  const isRootTab = TAB_ROOTS.has(pathname);
  const innerTitle = resolveInnerTitle(pathname);
  const backHref = resolveBackHref(pathname);

  const carregarUnread = useCallback(async () => {
    if (!alunoId) return;
    try {
      const lista = await gamificacaoRepository.listarNotificacoes(alunoId);
      setUnreadCount(lista.filter((n) => !n.lida).length);
    } catch {
      // Falha silenciosa para manter header responsivo
    }
  }, [alunoId]);

  useEffect(() => {
    carregarUnread();
    const onUpdated = () => carregarUnread();
    window.addEventListener("mtd_storage_updated", onUpdated);
    return () => window.removeEventListener("mtd_storage_updated", onUpdated);
  }, [carregarUnread]);

  const initials =
    nomeAluno
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || "")
      .join("") || "JA";

  return (
    <>
      <header className="sticky top-0 z-30 bg-[#F8F6F0]/90 backdrop-blur-md pwa-safe-top">
        <div className="max-w-5xl mx-auto px-5 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          {/* Esquerda: Marca Juno Academy (tabs raiz) ou Voltar + contexto (telas internas) */}
          <div className="flex items-center gap-2.5 min-w-0">
            {!isRootTab ? (
              <Link
                href={backHref}
                replace
                aria-label="Voltar"
                className="min-w-[48px] min-h-[48px] -ml-2 flex items-center justify-center rounded-2xl text-[#07162F] hover:bg-white/80 active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6038E8]"
              >
                <ArrowLeft className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
              </Link>
            ) : null}

            <Link
              href="/aluno"
              className="flex items-center gap-2.5 min-h-[48px] min-w-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6038E8] rounded-xl"
            >
              <span className="w-9 h-9 rounded-xl bg-[#07162F] border border-[#0B2146] flex items-center justify-center shrink-0 overflow-hidden shadow-xs">
                <Image
                  src="/assets/logo/juno-icon.png"
                  alt="Juno Academy"
                  width={36}
                  height={36}
                  className="w-9 h-9 object-cover"
                />
              </span>
              {isRootTab ? (
                <span className="text-[11px] sm:text-[13px] font-bold tracking-[0.08em] sm:tracking-[0.14em] uppercase text-[#6038E8] whitespace-nowrap">
                  JUNO ACADEMY
                </span>
              ) : (
                <span className="text-base font-bold text-[#07162F] truncate">
                  {innerTitle}
                </span>
              )}
            </Link>
          </div>

          {/* Direita: Notificações + Avatar/Perfil */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setNotifOpen(true)}
              aria-label={
                unreadCount > 0
                  ? `Notificações (${unreadCount} não lidas)`
                  : "Notificações"
              }
              className="relative min-w-[48px] min-h-[48px] flex items-center justify-center rounded-2xl text-[#07162F] hover:bg-white/80 active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6038E8]"
            >
              <Bell className="w-[22px] h-[22px]" strokeWidth={1.75} aria-hidden="true" />
              {unreadCount > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute top-2.5 right-2.5 w-2.5 h-2.5 rounded-full bg-[#6038E8] ring-2 ring-[#F8F6F0]"
                />
              )}
            </button>

            <Link
              href="/aluno/perfil"
              aria-label={`Perfil de ${nomeAluno}`}
              className="min-w-[48px] min-h-[48px] flex items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6038E8]"
            >
              <span className="w-10 h-10 rounded-full bg-[#07162F] border-2 border-[#D5A52E]/75 text-[#D5A52E] font-bold text-xs flex items-center justify-center overflow-hidden shadow-xs">
                {identity?.avatarUrl ? (
                  <Image
                    src={identity.avatarUrl}
                    alt={nomeAluno}
                    width={40}
                    height={40}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  initials
                )}
              </span>
            </Link>
          </div>
        </div>
      </header>

      <NotificacoesDrawer
        usuarioId={alunoId}
        isOpen={notifOpen}
        onClose={() => setNotifOpen(false)}
        onNotificacaoLida={carregarUnread}
      />
    </>
  );
}
