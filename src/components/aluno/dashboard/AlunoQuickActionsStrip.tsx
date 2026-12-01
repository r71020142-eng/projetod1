"use client";

import React from "react";
import Link from "next/link";
import { Sparkles, Layers, Video, FileText, ChevronRight } from "lucide-react";

interface AlunoQuickActionsStripProps {
  totalPraticasPendentes?: number;
  revisoesFlashcards?: number;
}

/**
 * Faixa de acesso rápido estilo App:
 * - Mobile/PWA: carrossel horizontal deslizável com snap (`snap-x`)
 * - Tablet/Desktop: grid responsivo de 4 colunas (`sm:grid-cols-4`)
 */
export function AlunoQuickActionsStrip({
  totalPraticasPendentes = 0,
  revisoesFlashcards = 0,
}: AlunoQuickActionsStripProps) {
  const items = [
    {
      title: "Praticar",
      subtitle:
        totalPraticasPendentes > 0
          ? `${totalPraticasPendentes} pendente${totalPraticasPendentes > 1 ? "s" : ""}`
          : "Atividades",
      href: "/aluno/atividades",
      icon: Sparkles,
      iconBg: "bg-[#5B2FE8]/10 text-[#5B2FE8]",
      badge: totalPraticasPendentes > 0 ? totalPraticasPendentes : undefined,
    },
    {
      title: "Flashcards",
      subtitle:
        revisoesFlashcards > 0 ? `${revisoesFlashcards} para revisar` : "Memorização",
      href: "/aluno/flashcards",
      icon: Layers,
      iconBg: "bg-violet-50 text-violet-600",
      badge: revisoesFlashcards > 0 ? revisoesFlashcards : undefined,
    },
    {
      title: "Self Presentation",
      subtitle: "Prática oral",
      href: "/aluno/self-presentation",
      icon: Video,
      iconBg: "bg-amber-50 text-amber-600",
    },
    {
      title: "Materiais",
      subtitle: "PDFs e áudios",
      href: "/aluno/materiais",
      icon: FileText,
      iconBg: "bg-sky-50 text-sky-600",
    },
  ];

  return (
    <section aria-label="Acesso rápido">
      <div className="flex overflow-x-auto snap-x snap-mandatory gap-2.5 -mx-4 px-4 pb-1 sm:mx-0 sm:px-0 sm:pb-0 sm:grid sm:grid-cols-4 sm:gap-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className="snap-start shrink-0 min-w-[156px] sm:min-w-0 flex items-center gap-3 rounded-2xl border border-[#DDDDE5]/90 bg-white p-3.5 shadow-2xs hover:border-[#5B2FE8]/40 hover:shadow-xs transition-all active:scale-[0.97] group"
            >
              <div
                className={`relative w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${item.iconBg}`}
              >
                <Icon className="w-5 h-5" aria-hidden="true" />
                {item.badge !== undefined && (
                  <span className="absolute -top-1 -right-1 h-4 min-w-4 px-1 rounded-full bg-[#5B2FE8] text-white text-[9px] font-bold flex items-center justify-center shadow-2xs">
                    {item.badge}
                  </span>
                )}
              </div>

              <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-[#07132E] truncate group-hover:text-[#5B2FE8] transition-colors">
                  {item.title}
                </p>
                <p className="text-[11px] text-[#60708F] truncate mt-0.5">
                  {item.subtitle}
                </p>
              </div>

              <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0 hidden sm:block group-hover:translate-x-0.5 transition-transform" />
            </Link>
          );
        })}
      </div>
    </section>
  );
}
