"use client";

import React from "react";
import Link from "next/link";
import { BookOpen, GalleryHorizontalEnd, MessagesSquare } from "lucide-react";
import { StudentSection } from "./StudentSection";

interface StudentQuickActionsProps {
  totalAtividadesPendentes?: number;
  revisoesFlashcards?: number;
}

export function StudentQuickActions({
  totalAtividadesPendentes = 0,
  revisoesFlashcards = 0,
}: StudentQuickActionsProps) {
  const actions = [
    {
      label: "Atividades",
      href: "/aluno/atividades",
      icon: BookOpen,
      badge: totalAtividadesPendentes > 0 ? totalAtividadesPendentes : undefined,
    },
    {
      label: "Flashcards",
      href: "/aluno/flashcards",
      icon: GalleryHorizontalEnd,
      badge: revisoesFlashcards > 0 ? revisoesFlashcards : undefined,
    },
    {
      label: "Conversação",
      href: "/aluno/conversacao",
      icon: MessagesSquare,
    },
  ];

  return (
    <StudentSection title="Prática rápida">
      <div className="student-surface-card grid grid-cols-3 divide-x divide-[#E7E4DD] overflow-hidden">
        {actions.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className="relative min-h-[92px] px-2 py-4 flex flex-col items-center justify-center gap-2 text-center hover:bg-[#F8F6F0]/70 active:bg-[#EEE9FF]/50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#6038E8] group"
            >
              <div className="relative flex items-center justify-center">
                <Icon
                  className="w-6 h-6 text-[#07162F] group-hover:text-[#6038E8] transition-colors"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                {item.badge !== undefined && (
                  <span
                    aria-label={`${item.badge} pendentes`}
                    className="absolute -top-2 -right-3 min-w-[18px] h-[18px] px-1 rounded-full bg-[#6038E8] text-white text-[10px] font-bold flex items-center justify-center"
                  >
                    {item.badge}
                  </span>
                )}
              </div>
              <span className="text-[13px] sm:text-sm font-semibold text-[#07162F] group-hover:text-[#6038E8] transition-colors">
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>
    </StudentSection>
  );
}
