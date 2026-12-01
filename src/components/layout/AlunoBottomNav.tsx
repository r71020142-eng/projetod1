"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  Home,
  TrendingUp,
  Sparkles,
  PlaySquare,
  LayoutGrid,
  FileText,
  Layers,
  Video,
  BarChart3,
  MessageSquare,
  Award,
  User,
  LogOut,
  X,
  ChevronRight,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/i18n/LanguageContext";

interface AlunoBottomNavProps {
  userName: string;
  userEmail?: string;
  userAvatar?: string | null;
  userInitials?: string;
}

const MAIS_ROUTES = [
  "/aluno/materiais",
  "/aluno/flashcards",
  "/aluno/self-presentation",
  "/aluno/avaliacoes",
  "/aluno/comunidade",
  "/aluno/conquistas",
  "/aluno/perfil",
];

/**
 * Barra de navegação inferior estilo App Nativo (Mobile & PWA < 1024px).
 * No PC/Desktop (>= 1024px) fica completamente oculta via `lg:hidden`.
 */
export function AlunoBottomNav({
  userName,
  userEmail,
  userAvatar,
  userInitials,
}: AlunoBottomNavProps) {
  const pathname = usePathname();
  const { t } = useLanguage();
  const [isMoreOpen, setIsMoreOpen] = useState(false);

  // Modo foco: oculta a barra inferior durante execução de atividade ou estudo SRS
  const isImmersiveMode =
    (pathname.startsWith("/aluno/atividades/") && pathname.endsWith("/realizar")) ||
    (pathname.startsWith("/aluno/flashcards/") && pathname.endsWith("/estudar"));

  // Fecha o Bottom Sheet ao trocar de rota
  useEffect(() => {
    setIsMoreOpen(false);
  }, [pathname]);

  // Suporte à tecla Escape e trava de scroll no body enquanto o sheet estiver aberto
  useEffect(() => {
    if (!isMoreOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsMoreOpen(false);
      }
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isMoreOpen]);

  if (isImmersiveMode) {
    return null;
  }

  const isInicio = pathname === "/aluno";
  const isJornada = pathname === "/aluno/jornada" || pathname.startsWith("/aluno/jornada/");
  const isPraticar =
    pathname === "/aluno/atividades" ||
    pathname.startsWith("/aluno/atividades/") ||
    pathname.startsWith("/aluno/exercicios");
  const isAulas = pathname === "/aluno/aulas" || pathname.startsWith("/aluno/aulas/");
  const isMaisActive = MAIS_ROUTES.some(
    (route) => pathname === route || pathname.startsWith(route + "/")
  );

  const moreItems = [
    {
      label: t("navMateriais", "Materiais"),
      href: "/aluno/materiais",
      icon: FileText,
      colorClass: "bg-sky-50 text-sky-600 border-sky-100",
    },
    {
      label: t("navFlashcards", "Flashcards"),
      href: "/aluno/flashcards",
      icon: Layers,
      colorClass: "bg-violet-50 text-violet-600 border-violet-100",
    },
    {
      label: t("navSelfPresentation", "Self Presentation"),
      href: "/aluno/self-presentation",
      icon: Video,
      colorClass: "bg-amber-50 text-amber-600 border-amber-100",
    },
    {
      label: t("navAvaliacoes", "Avaliações"),
      href: "/aluno/avaliacoes",
      icon: BarChart3,
      colorClass: "bg-emerald-50 text-emerald-600 border-emerald-100",
    },
    {
      label: t("navComunidade", "Comunidade"),
      href: "/aluno/comunidade",
      icon: MessageSquare,
      colorClass: "bg-rose-50 text-rose-600 border-rose-100",
      badge: 2,
    },
    {
      label: t("navConquistas", "Conquistas"),
      href: "/aluno/conquistas",
      icon: Award,
      colorClass: "bg-yellow-50 text-yellow-700 border-yellow-100",
    },
  ];

  return (
    <>
      {/* Bottom Tab Bar fixa no rodapé (Mobile/PWA apenas) */}
      <nav
        aria-label="Navegação principal do aplicativo"
        className="lg:hidden fixed inset-x-0 bottom-0 z-40 border-t border-[#E5E2DA] bg-white/95 backdrop-blur-xl shadow-[0_-8px_28px_rgba(7,19,46,0.06)] pb-[max(0.45rem,env(safe-area-inset-bottom,0px))] pt-1.5 px-2 select-none"
      >
        <div className="grid grid-cols-5 gap-1 max-w-lg mx-auto">
          <Link
            href="/aluno"
            className={cn(
              "flex flex-col items-center justify-center gap-0.5 min-h-[52px] rounded-2xl transition-all active:scale-95",
              isInicio ? "text-[#5B2FE8]" : "text-slate-500 hover:text-slate-800"
            )}
          >
            <span
              className={cn(
                "flex items-center justify-center w-10 h-7 rounded-full transition-colors",
                isInicio ? "bg-[#5B2FE8]/12" : "bg-transparent"
              )}
            >
              <Home className="w-5 h-5" strokeWidth={isInicio ? 2.4 : 2} />
            </span>
            <span className={cn("text-[10px] leading-tight", isInicio ? "font-bold" : "font-medium")}>
              {t("navDashboard", "Início")}
            </span>
          </Link>

          <Link
            href="/aluno/jornada"
            className={cn(
              "flex flex-col items-center justify-center gap-0.5 min-h-[52px] rounded-2xl transition-all active:scale-95",
              isJornada ? "text-[#5B2FE8]" : "text-slate-500 hover:text-slate-800"
            )}
          >
            <span
              className={cn(
                "flex items-center justify-center w-10 h-7 rounded-full transition-colors",
                isJornada ? "bg-[#5B2FE8]/12" : "bg-transparent"
              )}
            >
              <TrendingUp className="w-5 h-5" strokeWidth={isJornada ? 2.4 : 2} />
            </span>
            <span className={cn("text-[10px] leading-tight", isJornada ? "font-bold" : "font-medium")}>
              Jornada
            </span>
          </Link>

          <Link
            href="/aluno/atividades"
            className={cn(
              "flex flex-col items-center justify-center gap-0.5 min-h-[52px] rounded-2xl transition-all active:scale-95",
              isPraticar ? "text-[#5B2FE8]" : "text-slate-500 hover:text-slate-800"
            )}
          >
            <span
              className={cn(
                "flex items-center justify-center w-10 h-7 rounded-full transition-colors",
                isPraticar ? "bg-[#5B2FE8]/12" : "bg-transparent"
              )}
            >
              <Sparkles className="w-5 h-5" strokeWidth={isPraticar ? 2.4 : 2} />
            </span>
            <span className={cn("text-[10px] leading-tight", isPraticar ? "font-bold" : "font-medium")}>
              Praticar
            </span>
          </Link>

          <Link
            href="/aluno/aulas"
            className={cn(
              "flex flex-col items-center justify-center gap-0.5 min-h-[52px] rounded-2xl transition-all active:scale-95",
              isAulas ? "text-[#5B2FE8]" : "text-slate-500 hover:text-slate-800"
            )}
          >
            <span
              className={cn(
                "flex items-center justify-center w-10 h-7 rounded-full transition-colors",
                isAulas ? "bg-[#5B2FE8]/12" : "bg-transparent"
              )}
            >
              <PlaySquare className="w-5 h-5" strokeWidth={isAulas ? 2.4 : 2} />
            </span>
            <span className={cn("text-[10px] leading-tight", isAulas ? "font-bold" : "font-medium")}>
              {t("navMinhasAulas", "Aulas")}
            </span>
          </Link>

          <button
            type="button"
            onClick={() => setIsMoreOpen(true)}
            aria-expanded={isMoreOpen}
            aria-haspopup="dialog"
            className={cn(
              "flex flex-col items-center justify-center gap-0.5 min-h-[52px] rounded-2xl transition-all active:scale-95",
              isMaisActive || isMoreOpen ? "text-[#5B2FE8]" : "text-slate-500 hover:text-slate-800"
            )}
          >
            <span
              className={cn(
                "flex items-center justify-center w-10 h-7 rounded-full transition-colors",
                isMaisActive || isMoreOpen ? "bg-[#5B2FE8]/12" : "bg-transparent"
              )}
            >
              <LayoutGrid className="w-5 h-5" strokeWidth={isMaisActive || isMoreOpen ? 2.4 : 2} />
            </span>
            <span
              className={cn(
                "text-[10px] leading-tight",
                isMaisActive || isMoreOpen ? "font-bold" : "font-medium"
              )}
            >
              Mais
            </span>
          </button>
        </div>
      </nav>

      {/* Bottom Sheet "Mais" (Hub de recursos secundários e conta) */}
      {isMoreOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex items-end justify-center bg-slate-950/55 backdrop-blur-xs animate-in fade-in"
          role="dialog"
          aria-modal="true"
          aria-label="Mais recursos do aplicativo"
          onClick={() => setIsMoreOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-t-3xl bg-white p-5 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] shadow-2xl border-t border-slate-200/80 animate-in slide-in-from-bottom-4 duration-200 max-h-[85dvh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drag Handle */}
            <div className="w-10 h-1.5 rounded-full bg-slate-300 mx-auto mb-4" aria-hidden="true" />

            {/* Header do Sheet com Perfil do Aluno */}
            <div className="flex items-center justify-between gap-3 mb-5">
              <Link
                href="/aluno/perfil"
                onClick={() => setIsMoreOpen(false)}
                className="flex items-center gap-3 min-w-0 flex-1 p-2.5 rounded-2xl bg-[#FAF8F3] border border-[#E5E2DA] active:scale-[0.99] transition-transform"
              >
                <div className="relative h-11 w-11 rounded-full overflow-hidden shrink-0 border border-[#D4AF37]/40 flex items-center justify-center font-bold text-sm bg-[#1F1B38] text-[#D4AF37]">
                  {userAvatar ? (
                    <Image
                      src={userAvatar}
                      alt={userName}
                      fill
                      className="object-cover"
                      sizes="44px"
                      unoptimized
                    />
                  ) : (
                    <span>{userInitials || "AL"}</span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-[#07132E] truncate">{userName}</p>
                  {userEmail && (
                    <p className="text-[11px] text-slate-500 truncate">{userEmail}</p>
                  )}
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#5B2FE8] mt-0.5">
                    <User className="w-3 h-3" /> Ver meu perfil
                  </span>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              </Link>

              <button
                type="button"
                onClick={() => setIsMoreOpen(false)}
                aria-label="Fechar menu"
                className="h-10 w-10 rounded-full bg-slate-100 text-slate-600 flex items-center justify-center shrink-0 active:scale-95 transition"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Grid de Recursos (App Icon Tiles) */}
            <div className="grid grid-cols-2 gap-2.5 mb-5">
              {moreItems.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href || pathname.startsWith(item.href + "/");
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setIsMoreOpen(false)}
                    className={cn(
                      "flex items-center gap-3 p-3.5 rounded-2xl border transition-all active:scale-[0.98] min-h-[60px]",
                      active
                        ? "bg-[#5B2FE8]/8 border-[#5B2FE8]/40 text-[#5B2FE8]"
                        : "bg-white border-slate-200/90 text-slate-800 hover:bg-slate-50"
                    )}
                  >
                    <div
                      className={cn(
                        "w-10 h-10 rounded-xl border flex items-center justify-center shrink-0",
                        item.colorClass
                      )}
                    >
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1 flex items-center justify-between gap-1">
                      <span className="text-xs font-bold truncate">{item.label}</span>
                      {item.badge !== undefined && (
                        <span className="inline-flex h-5 min-w-5 px-1.5 items-center justify-center rounded-full bg-[#EF4444] text-[10px] font-bold text-white">
                          {item.badge}
                        </span>
                      )}
                    </div>
                  </Link>
                );
              })}
            </div>

            {/* Ação de Sair da Conta */}
            <form action="/api/auth/logout" method="POST">
              <button
                type="submit"
                className="w-full flex items-center justify-center gap-2 py-3.5 px-4 rounded-2xl bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs border border-rose-200/80 transition active:scale-[0.99] min-h-[48px]"
              >
                <LogOut className="w-4 h-4" />
                <span>{t("logout", "Sair da conta")}</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
