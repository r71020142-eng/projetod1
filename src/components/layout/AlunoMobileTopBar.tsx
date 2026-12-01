"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { ArrowLeft, Bell } from "lucide-react";
import { NotificacoesDrawer } from "@/components/notificacoes/NotificacoesDrawer";
import { LanguageSwitcher } from "@/components/common/LanguageSwitcher";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { gamificacaoRepository } from "@/data/api";

interface AlunoMobileTopBarProps {
  userName: string;
  userAvatar?: string | null;
  userInitials?: string;
  alunoId?: string | null;
}

const TAB_ROOT_TITLES: Record<string, string> = {
  "/aluno": "Início",
  "/aluno/jornada": "Minha Jornada",
  "/aluno/atividades": "Praticar",
  "/aluno/aulas": "Minhas Aulas",
};

function resolveScreenTitle(pathname: string, firstName: string): {
  title: string;
  subtitle?: string;
  showBack: boolean;
} {
  if (pathname === "/aluno") {
    return {
      title: `Olá, ${firstName}`,
      subtitle: "Juno Academy",
      showBack: false,
    };
  }
  if (pathname in TAB_ROOT_TITLES) {
    return {
      title: TAB_ROOT_TITLES[pathname],
      showBack: false,
    };
  }
  if (pathname.startsWith("/aluno/atividades/historico")) {
    return { title: "Histórico", showBack: true };
  }
  if (pathname.startsWith("/aluno/atividades/") && pathname.endsWith("/realizar")) {
    return { title: "Atividade", showBack: true };
  }
  if (pathname.startsWith("/aluno/atividades") || pathname.startsWith("/aluno/exercicios")) {
    return { title: "Atividade", showBack: true };
  }
  if (pathname.startsWith("/aluno/materiais")) {
    return { title: "Materiais", showBack: true };
  }
  if (pathname.startsWith("/aluno/flashcards")) {
    return { title: "Flashcards", showBack: true };
  }
  if (pathname.startsWith("/aluno/self-presentation")) {
    return { title: "Self Presentation", showBack: true };
  }
  if (pathname.startsWith("/aluno/avaliacoes")) {
    return { title: "Avaliações", showBack: true };
  }
  if (pathname.startsWith("/aluno/comunidade")) {
    return { title: "Comunidade", showBack: true };
  }
  if (pathname.startsWith("/aluno/conquistas")) {
    return { title: "Conquistas", showBack: true };
  }
  if (pathname.startsWith("/aluno/perfil")) {
    return { title: "Meu Perfil", showBack: true };
  }
  return { title: "Juno Academy", showBack: true };
}

/**
 * Top Bar estilo aplicativo nativo (visível apenas no mobile/tablet e PWA < 1024px).
 * No desktop (>= 1024px) permanece oculta para preservar o Header e Sidebar completos.
 */
export function AlunoMobileTopBar({
  userName,
  userAvatar,
  userInitials,
  alunoId,
}: AlunoMobileTopBarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { t } = useLanguage();

  const [isNotificacoesOpen, setIsNotificacoesOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  const usuarioNotifId = alunoId || "alu-001";
  const firstName = userName?.trim().split(/\s+/)[0] || "Aluno";
  const screenInfo = resolveScreenTitle(pathname, firstName);

  const checkUnread = useCallback(async () => {
    try {
      const lista = await gamificacaoRepository.listarNotificacoes(usuarioNotifId);
      setUnreadCount(lista.filter((n) => !n.lida).length);
    } catch {
      // Fallback silencioso
    }
  }, [usuarioNotifId]);

  useEffect(() => {
    checkUnread();
  }, [checkUnread]);

  const handleBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push("/aluno");
    }
  };

  return (
    <header
      className="lg:hidden sticky top-0 z-30 w-full border-b border-[#E5E2DA]/80 bg-[#FAF8F3]/95 backdrop-blur-xl select-none pt-[env(safe-area-inset-top,0px)]"
      style={{
        WebkitTransform: "translateZ(0)",
        transform: "translateZ(0)",
      }}
    >
      <div className="flex h-14 w-full items-center justify-between px-3.5 pl-[max(0.875rem,env(safe-area-inset-left,0px))] pr-[max(0.875rem,env(safe-area-inset-right,0px))]">
        {/* Esquerda: Botão Voltar (telas internas) ou Logo/Saudação (tabs raiz) */}
        <div className="flex items-center gap-2.5 min-w-0">
          {screenInfo.showBack ? (
            <button
              type="button"
              onClick={handleBack}
              aria-label="Voltar"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white border border-[#E5E2DA] text-[#07132E] shadow-2xs active:scale-95 transition-transform shrink-0"
            >
              <ArrowLeft className="h-4.5 w-4.5" />
            </button>
          ) : (
            <Link
              href="/aluno"
              className="w-9 h-9 rounded-xl bg-[#080a19] border border-amber-400/25 p-1 flex items-center justify-center shadow-xs shrink-0 active:scale-95 transition-transform"
              aria-label="Juno Academy Início"
            >
              <Image
                src="/assets/logo/juno-logo.png"
                alt="Juno Academy"
                width={30}
                height={30}
                className="w-full h-full object-contain"
                unoptimized
              />
            </Link>
          )}

          <div className="min-w-0">
            {screenInfo.subtitle && (
              <span className="block text-[10px] font-bold uppercase tracking-[0.16em] text-[#5B2FE8] leading-none mb-0.5">
                {screenInfo.subtitle}
              </span>
            )}
            <h1 className="text-base font-extrabold tracking-tight text-[#07132E] truncate leading-tight">
              {screenInfo.title}
            </h1>
          </div>
        </div>

        {/* Direita: Idioma, Notificações e Avatar direto para Perfil */}
        <div className="flex items-center gap-1.5 shrink-0">
          <LanguageSwitcher />

          <button
            type="button"
            onClick={() => setIsNotificacoesOpen(true)}
            aria-label={
              unreadCount > 0
                ? `${t("notifications", "Notificações")} (${unreadCount})`
                : t("notifications", "Notificações")
            }
            className="relative inline-flex h-10 w-10 items-center justify-center rounded-full text-[#07132E] hover:bg-black/5 active:scale-95 transition"
          >
            <Bell className="h-5 w-5" />
            {unreadCount > 0 && (
              <span className="absolute top-2 right-2 h-2 w-2 rounded-full bg-[#EF4444] ring-2 ring-[#FAF8F3]" />
            )}
          </button>

          <Link
            href="/aluno/perfil"
            aria-label="Abrir meu perfil"
            className="relative h-9 w-9 rounded-full overflow-hidden shrink-0 border border-[#D4AF37]/40 shadow-xs flex items-center justify-center font-bold text-xs bg-[#1F1B38] text-[#D4AF37] active:scale-95 transition-transform"
          >
            {userAvatar ? (
              <Image
                src={userAvatar}
                alt={userName}
                fill
                className="object-cover object-center"
                sizes="36px"
                unoptimized
              />
            ) : (
              <span className="tracking-wider">{userInitials || "AL"}</span>
            )}
          </Link>
        </div>
      </div>

      <NotificacoesDrawer
        usuarioId={usuarioNotifId}
        isOpen={isNotificacoesOpen}
        onClose={() => {
          setIsNotificacoesOpen(false);
          checkUnread();
        }}
        onNotificacaoLida={checkUnread}
      />
    </header>
  );
}
