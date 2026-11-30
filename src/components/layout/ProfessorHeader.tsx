"use client";

import React, { useState, useRef, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Menu, ChevronDown, LogOut, User } from "lucide-react";
import { getBrowserSupabaseClient } from "@/lib/supabase/client";

interface ProfessorHeaderProps {
  userName: string;
  userEmail?: string;
  userAvatar?: string | null;
  userInitials?: string;
  onToggleMobileMenu: () => void;
}

export function ProfessorHeader({
  userName,
  userEmail,
  userAvatar,
  userInitials = "PR",
  onToggleMobileMenu,
}: ProfessorHeaderProps) {
  const router = useRouter();
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        userMenuRef.current &&
        !userMenuRef.current.contains(event.target as Node)
      ) {
        setIsUserMenuOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsUserMenuOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const handleLogout = async () => {
    try {
      const supabase = getBrowserSupabaseClient();
      if (supabase) {
        await supabase.auth.signOut();
      }
    } finally {
      router.push("/login");
      router.refresh();
    }
  };

  return (
    <header className="sticky top-0 z-20 flex h-16 w-full items-center justify-between border-b border-indigo-950/20 bg-white/95 px-4 backdrop-blur-md transition-all sm:px-6 lg:px-8 shadow-xs">
      {/* Left: Mobile hamburger & title */}
      <div className="flex items-center gap-3">
        <button
          onClick={onToggleMobileMenu}
          className="rounded-xl p-2 text-slate-600 hover:bg-slate-100 lg:hidden focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
          aria-label="Abrir menu de navegação"
        >
          <Menu className="h-6 w-6" aria-hidden="true" />
        </button>

        <div className="flex items-center gap-2">
          <span className="hidden sm:inline-block rounded-md bg-indigo-50 border border-indigo-200/60 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
            Docência
          </span>
          <h1 className="text-base sm:text-lg font-bold text-slate-800 tracking-tight">
            Portal do Professor
          </h1>
        </div>
      </div>

      {/* Right: Professor Identity & Actions */}
      <div className="flex items-center gap-4">
        {/* User Profile dropdown */}
        <div className="relative" ref={userMenuRef}>
          <button
            onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
            className="flex items-center gap-3 rounded-full p-1 transition-all hover:bg-slate-100 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
            aria-expanded={isUserMenuOpen}
            aria-haspopup="true"
            aria-label="Menu do usuário"
          >
            <div className="relative flex h-9 w-9 items-center justify-center overflow-hidden rounded-full bg-gradient-to-tr from-indigo-700 to-indigo-500 text-xs font-bold text-white shadow-xs">
              {userAvatar ? (
                <Image
                  src={userAvatar}
                  alt={userName}
                  fill
                  className="object-cover"
                />
              ) : (
                <span>{userInitials}</span>
              )}
            </div>
            <div className="hidden text-left md:block">
              <p className="text-xs font-semibold text-slate-800 leading-tight">
                {userName}
              </p>
              <p className="text-[11px] font-medium text-slate-500 leading-tight truncate max-w-[160px]">
                {userEmail || "Professor"}
              </p>
            </div>
            <ChevronDown
              className={`h-4 w-4 text-slate-400 transition-transform duration-200 ${
                isUserMenuOpen ? "rotate-180" : ""
              }`}
              aria-hidden="true"
            />
          </button>

          {isUserMenuOpen && (
            <div
              className="absolute right-0 mt-2 w-56 rounded-2xl border border-slate-200/80 bg-white p-2 shadow-xl ring-1 ring-black/5 animate-in fade-in zoom-in-95 duration-100"
              role="menu"
              aria-orientation="vertical"
            >
              <div className="border-b border-slate-100 px-3 py-2">
                <p className="text-xs font-bold text-slate-800">{userName}</p>
                <p className="text-[11px] text-slate-500 truncate">{userEmail}</p>
                <span className="mt-1.5 inline-block text-[10px] font-semibold uppercase tracking-wider text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded-full">
                  Professor
                </span>
              </div>

              <div className="py-1">
                <Link
                  href="/professor/perfil"
                  onClick={() => setIsUserMenuOpen(false)}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-indigo-600 transition-colors"
                  role="menuitem"
                >
                  <User className="h-4 w-4 text-slate-400" aria-hidden="true" />
                  Meu Perfil
                </Link>
              </div>

              <div className="border-t border-slate-100 pt-1">
                <button
                  onClick={handleLogout}
                  className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50 transition-colors"
                  role="menuitem"
                >
                  <LogOut className="h-4 w-4 text-red-500" aria-hidden="true" />
                  Sair da Plataforma
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
