"use client";

import React, { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  FileText,
  ClipboardCheck,
  Mic2,
  MessagesSquare,
  Users,
  Award,
  User,
  LogOut,
  X,
  Globe,
  ChevronRight,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { SUPPORTED_LANGUAGES, Locale } from "@/lib/i18n/translations";

interface StudentMoreSheetProps {
  isOpen: boolean;
  onClose: () => void;
  nomeAluno: string;
  emailAluno?: string;
  triggerRef?: React.RefObject<HTMLButtonElement>;
}

const SECONDARY_LINKS = [
  {
    href: "/aluno/conversacao",
    label: "Conversação",
    subtitle: "Simulações guiadas com roteiros prontos",
    icon: MessagesSquare,
  },
  {
    href: "/aluno/materiais",
    label: "Materiais",
    subtitle: "PDFs, guias e áudios de apoio",
    icon: FileText,
  },
  {
    href: "/aluno/avaliacoes",
    label: "Avaliações",
    subtitle: "Provas, testes e boletim",
    icon: ClipboardCheck,
  },
  {
    href: "/aluno/self-presentation",
    label: "Self Presentation",
    subtitle: "Apresentação oral e feedback",
    icon: Mic2,
  },
  {
    href: "/aluno/comunidade",
    label: "Comunidade",
    subtitle: "Trocas com colegas e professores",
    icon: Users,
  },
  {
    href: "/aluno/conquistas",
    label: "Conquistas",
    subtitle: "Medalhas e marcos de estudo",
    icon: Award,
  },
  {
    href: "/aluno/perfil",
    label: "Perfil",
    subtitle: "Seus dados, turmas e senha",
    icon: User,
  },
] as const;

export function StudentMoreSheet({
  isOpen,
  onClose,
  nomeAluno,
  emailAluno,
  triggerRef,
}: StudentMoreSheetProps) {
  const pathname = usePathname();
  const sheetRef = useRef<HTMLDivElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const wasOpenRef = useRef(false);
  const { locale, setLocale } = useLanguage();

  useEffect(() => {
    if (isOpen) {
      wasOpenRef.current = true;
      const previousOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      const focusTimer = window.setTimeout(() => {
        closeButtonRef.current?.focus();
      }, 20);

      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.key === "Escape") {
          e.preventDefault();
          onClose();
          return;
        }
        if (e.key === "Tab" && sheetRef.current) {
          const focusables = sheetRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'
          );
          if (focusables.length === 0) return;
          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
      };

      document.addEventListener("keydown", handleKeyDown);
      return () => {
        window.clearTimeout(focusTimer);
        document.body.style.overflow = previousOverflow;
        document.removeEventListener("keydown", handleKeyDown);
      };
    }

    if (wasOpenRef.current) {
      wasOpenRef.current = false;
      triggerRef?.current?.focus();
    }
  }, [isOpen, onClose, triggerRef]);

  if (!isOpen) return null;

  const initials = nomeAluno
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("") || "JA";

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="student-more-sheet-title"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-[#07162F]/55 backdrop-blur-xs transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Bottom Sheet (mobile) / Centered Dialog (tablet & desktop) */}
      <div
        ref={sheetRef}
        className="relative z-10 w-full sm:max-w-md bg-[#F8F6F0] rounded-t-3xl sm:rounded-3xl shadow-2xl border border-[#E7E4DD] max-h-[88dvh] flex flex-col overflow-hidden"
      >
        {/* Alça visual mobile */}
        <div className="flex justify-center pt-3 pb-1 sm:hidden" aria-hidden="true">
          <div className="w-10 h-1.5 rounded-full bg-[#07162F]/20" />
        </div>

        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-5 pt-3 pb-4 bg-white border-b border-[#E7E4DD]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-11 h-11 rounded-full bg-[#07162F] border-2 border-[#D5A52E]/70 text-[#D5A52E] font-bold text-sm flex items-center justify-center shrink-0">
              {initials}
            </div>
            <div className="min-w-0">
              <h2
                id="student-more-sheet-title"
                className="text-base font-bold text-[#07162F] truncate"
              >
                {nomeAluno}
              </h2>
              {emailAluno && (
                <p className="text-xs text-[#667085] truncate">{emailAluno}</p>
              )}
            </div>
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Fechar menu"
            className="min-w-[48px] min-h-[48px] flex items-center justify-center rounded-2xl text-[#667085] hover:text-[#07162F] hover:bg-[#F8F6F0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6038E8] transition-colors"
          >
            <X className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="overflow-y-auto px-5 py-4 space-y-5 pwa-safe-bottom">
          {/* Menu Links */}
          <nav aria-label="Mais recursos do aluno">
            <ul className="bg-white rounded-[20px] border border-[#E7E4DD] divide-y divide-[#E7E4DD] overflow-hidden shadow-2xs">
              {SECONDARY_LINKS.map((item) => {
                const Icon = item.icon;
                const active =
                  pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <li key={item.href}>
                    <Link
                      href={item.href}
                      onClick={onClose}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex items-center justify-between gap-3 px-4 py-3 min-h-[56px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#6038E8]",
                        active
                          ? "bg-[#EEE9FF]/70 text-[#6038E8]"
                          : "hover:bg-[#F8F6F0]/80 text-[#07162F]"
                      )}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={cn(
                            "w-10 h-10 rounded-xl flex items-center justify-center shrink-0",
                            active
                              ? "bg-[#6038E8] text-white"
                              : "bg-[#F8F6F0] text-[#07162F]"
                          )}
                        >
                          <Icon className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                          <span className="block text-[15px] font-semibold leading-tight truncate">
                            {item.label}
                          </span>
                          <span className="block text-xs text-[#667085] truncate mt-0.5">
                            {item.subtitle}
                          </span>
                        </div>
                      </div>
                      <ChevronRight
                        className={cn(
                          "w-4 h-4 shrink-0",
                          active ? "text-[#6038E8]" : "text-[#667085]"
                        )}
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          {/* Preferência de idioma */}
          <div className="bg-white rounded-[20px] border border-[#E7E4DD] p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#667085]">
              <Globe className="w-4 h-4 text-[#6038E8]" strokeWidth={1.75} aria-hidden="true" />
              <span>Idioma do aplicativo</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {SUPPORTED_LANGUAGES.map((lang) => {
                const selected = lang.code === locale;
                return (
                  <button
                    key={lang.code}
                    type="button"
                    onClick={() => setLocale(lang.code as Locale)}
                    className={cn(
                      "min-h-[44px] px-2.5 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6038E8]",
                      selected
                        ? "bg-[#EEE9FF] border-[#6038E8] text-[#6038E8]"
                        : "bg-[#F8F6F0] border-[#E7E4DD] text-[#07162F] hover:bg-white"
                    )}
                    aria-pressed={selected}
                  >
                    <span>{lang.flag}</span>
                    <span className="uppercase">{lang.code}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Logout */}
          <form action="/api/auth/logout" method="POST">
            <button
              type="submit"
              className="w-full min-h-[48px] flex items-center justify-center gap-2 rounded-2xl bg-white border border-[#E7E4DD] text-[#D92D20] font-semibold text-sm hover:bg-red-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D92D20]"
            >
              <LogOut className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              <span>Sair da conta</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
