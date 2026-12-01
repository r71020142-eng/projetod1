import React from "react";

export function StudentDashboardSkeleton() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Carregando seu painel">
      {/* Saudação skeleton */}
      <div className="space-y-2.5 pt-1">
        <div className="h-8 w-56 rounded-xl bg-[#E7E4DD]" />
        <div className="h-4 w-48 rounded-lg bg-[#E7E4DD]/80" />
        <div className="flex gap-2.5 pt-1">
          <div className="h-10 w-44 rounded-full bg-[#E7E4DD]" />
          <div className="h-10 w-40 rounded-full bg-[#E7E4DD]" />
        </div>
      </div>

      {/* Plano de hoje skeleton */}
      <div className="h-56 rounded-[20px] bg-[#07162F]/20" />

      {/* Prática rápida skeleton */}
      <div className="space-y-3">
        <div className="h-6 w-36 rounded-lg bg-[#E7E4DD]" />
        <div className="h-24 rounded-[20px] bg-white border border-[#E7E4DD]" />
      </div>

      {/* Próxima aula skeleton */}
      <div className="h-[72px] rounded-[18px] bg-[#07162F]/15" />

      {/* Resumo semanal skeleton */}
      <div className="space-y-3">
        <div className="h-6 w-40 rounded-lg bg-[#E7E4DD]" />
        <div className="h-36 rounded-[20px] bg-white border border-[#E7E4DD]" />
      </div>
    </div>
  );
}

export function StudentHubSkeleton() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Carregando conteúdo">
      <div className="h-7 w-48 rounded-lg bg-[#E7E4DD]" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="h-40 rounded-[20px] bg-white border border-[#E7E4DD]" />
        <div className="h-40 rounded-[20px] bg-white border border-[#E7E4DD]" />
        <div className="h-40 rounded-[20px] bg-white border border-[#E7E4DD]" />
      </div>
    </div>
  );
}
