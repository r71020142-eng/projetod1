"use client";

import React from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  Home,
  Users,
  GraduationCap,
  BookOpen,
  Calendar,
  BarChart2,
  FileText,
  Video,
  Layers,
  MessageSquare,
  Award,
  Settings,
  X,
  CheckSquare,
  UserCheck,
  Star,
  Smartphone,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { isRouteAllowedForRole, type UserRole } from "@/lib/auth/permissions";
import { useLanguage } from "@/lib/i18n/LanguageContext";
import { TranslationKey } from "@/lib/i18n/translations";

interface AdminNavItem {
  title: string;
  href: string;
  icon: import("lucide-react").LucideIcon;
  exact?: boolean;
  badge?: number | string;
  transKey?: TranslationKey;
}

// Navegação oficial administrativa e pedagógica
const ADMIN_NAV_ITEMS: AdminNavItem[] = [
  { title: "Visão geral", href: "/admin", icon: Home, exact: true, transKey: "navDashboard" },
  { title: "Alunos", href: "/admin/alunos", icon: Users, transKey: "navAlunos" },
  { title: "Solicitações", href: "/admin/solicitacoes-cadastro", icon: UserCheck },
  { title: "Professores", href: "/admin/professores", icon: GraduationCap, transKey: "navProfessores" },
  { title: "Turmas", href: "/admin/turmas", icon: BookOpen, transKey: "navTurmas" },
  { title: "Agenda", href: "/admin/agenda", icon: Calendar, transKey: "navAgenda" },
  { title: "Materiais", href: "/admin/materiais", icon: FileText, transKey: "navMateriais" },
  { title: "Avaliações", href: "/admin/avaliacoes", icon: BarChart2, transKey: "navAvaliacoes" },
  { title: "Avaliações Aulas", href: "/admin/avaliacoes-aulas", icon: Star },
  { title: "Exercícios", href: "/admin/exercicios", icon: CheckSquare, transKey: "navExercicios" },
  { title: "Self Presentation", href: "/admin/self-presentation", icon: Video, transKey: "navSelfPresentation" },
  { title: "Flashcards", href: "/admin/flashcards", icon: Layers, transKey: "navFlashcards" },
  { title: "Comunidade", href: "/admin/comunidade", icon: MessageSquare, transKey: "navComunidade" },
  { title: "Conquistas", href: "/admin/conquistas", icon: Award, transKey: "navConquistas" },
  { title: "WhatsApp", href: "/admin/integracoes/whatsapp", icon: Smartphone },
  { title: "Configurações", href: "/admin/configuracoes", icon: Settings, transKey: "navConfiguracoes" },
];

interface AdminSidebarProps {
  isOpenMobile: boolean;
  onCloseMobile: () => void;
  userRole?: UserRole;
}

export function AdminSidebar({
  isOpenMobile,
  onCloseMobile,
  userRole,
}: AdminSidebarProps) {
  const pathname = usePathname();
  const { t, locale } = useLanguage();

  const filteredNavItems = React.useMemo(() => {
    if (userRole === "professor") {
      return ADMIN_NAV_ITEMS.filter((item) =>
        isRouteAllowedForRole(item.href, "professor")
      );
    }
    return ADMIN_NAV_ITEMS;
  }, [userRole]);

  const navContent = (
    <div className="flex h-full flex-col justify-between p-4 text-white bg-[#0D0B2E]">
      <div className="space-y-6">
        {/* Brand Header */}
        <div className="flex items-center justify-between px-2 pt-2">
          <Link href="/admin" className="flex items-center gap-2.5 group">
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
                <span className="text-[#6366F1] font-extrabold text-[15px]">
                  ACADEMY
                </span>
              </div>
              <span className="text-[9px] font-semibold text-[#EDB84E] tracking-[0.2em] uppercase mt-0.5">
                Management
              </span>
            </div>
          </Link>

          <button
            onClick={onCloseMobile}
            className="rounded-xl p-1.5 text-slate-400 hover:bg-white/10 lg:hidden"
            aria-label="Fechar menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation items matching Image 2 */}
        <nav className="space-y-1" aria-label="Navegação Administrativa">
          {filteredNavItems.map((item, idx) => {
            // "Visão geral" is active when on /admin
            const active = idx === 0 && pathname === "/admin";
            const Icon = item.icon;

            return (
              <Link
                key={item.title}
                href={item.href}
                onClick={onCloseMobile}
                className={cn(
                  "group flex items-center justify-between rounded-xl px-4 py-2.5 text-sm font-medium transition-all duration-150",
                  active
                    ? "bg-[#5B4DFC] text-white font-semibold shadow-md shadow-indigo-600/30"
                    : "text-slate-300 hover:bg-white/5 hover:text-white"
                )}
              >
                <div className="flex items-center gap-3.5">
                  <Icon
                    className={cn(
                      "h-5 w-5 transition-colors",
                      active ? "text-white" : "text-slate-400 group-hover:text-slate-200"
                    )}
                  />
                  <span>{item.transKey ? t(item.transKey, item.title) : item.title}</span>
                </div>
                {item.badge !== undefined && (
                  <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#EF4444] text-[11px] font-bold text-white shadow-xs">
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Bottom promotional card matching Image 2 with illustration of person with laptop */}
      <div className="mt-6 pt-2">
        <div className="relative overflow-hidden rounded-2xl bg-[#161347] p-4 border border-indigo-500/10 flex items-center justify-between">
          <div className="z-10 max-w-[125px]">
            <p className="text-xs font-semibold text-slate-200 leading-snug">
              {locale === "en" ? (
                <>
                  Education <br />
                  that transforms <br />
                  <span className="text-slate-400 font-normal">with Juno Academy.</span>
                </>
              ) : locale === "fr" ? (
                <>
                  Une éducation <br />
                  qui transforme <br />
                  <span className="text-slate-400 font-normal">avec Juno Academy.</span>
                </>
              ) : locale === "es" ? (
                <>
                  Educación <br />
                  que transforma <br />
                  <span className="text-slate-400 font-normal">con Juno Academy.</span>
                </>
              ) : locale === "it" ? (
                <>
                  Educazione <br />
                  che trasforma <br />
                  <span className="text-slate-400 font-normal">con Juno Academy.</span>
                </>
              ) : locale === "zh" ? (
                <>
                  改变未来的教育 <br />
                  <span className="text-slate-400 font-normal">Juno Academy</span>
                </>
              ) : (
                <>
                  Educação <br />
                  que transforma <br />
                  <span className="text-slate-400 font-normal">com a Juno Academy.</span>
                </>
              )}
            </p>
          </div>

          {/* Clean Vector Character with Laptop matching Image 2 */}
          <div className="relative w-16 h-16 shrink-0">
            <svg viewBox="0 0 80 80" width="64" height="64" className="w-full h-full">
              {/* Person head */}
              <circle cx="50" cy="28" r="9" fill="#FFC999" />
              {/* Hair */}
              <path d="M42 26 C42 18, 56 16, 58 24 C54 22, 45 22, 42 26 Z" fill="#241E38" />
              {/* Body in purple */}
              <path d="M38 42 C40 36, 60 36, 62 42 L66 65 L34 65 Z" fill="#8B5CF6" />
              {/* Arms and Laptop */}
              <path d="M34 50 L20 60 L36 60 Z" fill="#FFC999" />
              {/* Laptop screen */}
              <polygon points="12,48 34,48 30,62 8,62" fill="#C7D2FE" />
              <polygon points="14,50 32,50 29,60 11,60" fill="#E0E7FF" />
              <circle cx="21" cy="55" r="2" fill="#8B5CF6" />
              {/* Laptop base */}
              <polygon points="6,62 32,62 36,66 10,66" fill="#94A3B8" />
            </svg>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop permanent dark sidebar */}
      <aside className="hidden lg:flex lg:w-60 lg:flex-col sticky top-0 h-screen overflow-y-auto bg-[#0D0B2E] border-r border-indigo-950/40 shrink-0 select-none">
        {navContent}
      </aside>

      {/* Mobile Drawer Backdrop */}
      {isOpenMobile && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-xs lg:hidden animate-in fade-in"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      {/* Mobile Drawer Panel */}
      <div
        className={cn(
          "fixed inset-y-0 left-0 z-50 w-64 bg-[#0D0B2E] shadow-2xl transition-transform duration-300 ease-in-out lg:hidden",
          isOpenMobile ? "translate-x-0" : "-translate-x-full"
        )}
      >
        {navContent}
      </div>
    </>
  );
}
