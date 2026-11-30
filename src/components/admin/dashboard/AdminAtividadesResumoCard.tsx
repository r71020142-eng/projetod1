"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { BookOpen, ArrowRight, Target } from "lucide-react";

export function AdminAtividadesResumoCard() {
  const [indicadores, setIndicadores] = useState<{
    totalAtividades: number;
    totalPublicadas: number;
    totalTentativas: number;
    totalConcluidas: number;
    mediaAcertos: number;
  }>({
    totalAtividades: 0,
    totalPublicadas: 0,
    totalTentativas: 0,
    totalConcluidas: 0,
    mediaAcertos: 0,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchIndicadores() {
      try {
        const res = await fetch("/api/admin/atividades");
        if (res.ok) {
          const json = await res.json();
          if (json.success && json.indicadores) {
            setIndicadores(json.indicadores);
          }
        }
      } catch (err) {
        console.warn("[AdminAtividadesResumoCard] Erro ao carregar indicadores:", err);
      } finally {
        setLoading(false);
      }
    }
    fetchIndicadores();
  }, []);

  return (
    <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <div className="rounded-xl bg-purple-100 p-2 text-purple-700">
              <BookOpen className="h-4 w-4 text-purple-600" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900 tracking-tight">
                Atividades Interativas
              </h3>
              <p className="text-xs text-slate-500">Biblioteca pedagógica & engajamento</p>
            </div>
          </div>

          <Link
            href="/admin/exercicios"
            className="text-xs font-bold text-purple-700 hover:text-purple-900 inline-flex items-center gap-1 group"
          >
            <span>Ver banco</span>
            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>

        <div className="grid grid-cols-3 gap-2 py-4">
          <div className="bg-slate-50 rounded-2xl p-3 border border-slate-100 text-center">
            <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
              Publicadas
            </span>
            <span className="text-xl font-black text-slate-900 mt-1 block">
              {loading ? "..." : indicadores.totalPublicadas}
            </span>
            <span className="text-[10px] text-slate-500">
              de {indicadores.totalAtividades} criadas
            </span>
          </div>

          <div className="bg-purple-50/50 rounded-2xl p-3 border border-purple-100/60 text-center">
            <span className="text-[10px] uppercase font-bold text-purple-600 block tracking-wider">
              Tentativas
            </span>
            <span className="text-xl font-black text-purple-900 mt-1 block">
              {loading ? "..." : indicadores.totalTentativas}
            </span>
            <span className="text-[10px] text-purple-700">
              {indicadores.totalConcluidas} concluídas
            </span>
          </div>

          <div className="bg-emerald-50/50 rounded-2xl p-3 border border-emerald-100/60 text-center">
            <span className="text-[10px] uppercase font-bold text-emerald-600 block tracking-wider">
              Média Acerto
            </span>
            <span className="text-xl font-black text-emerald-900 mt-1 block">
              {loading ? "..." : `${indicadores.mediaAcertos}%`}
            </span>
            <span className="text-[10px] text-emerald-700">
              desempenho
            </span>
          </div>
        </div>
      </div>

      <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
        <span className="flex items-center gap-1 text-[11px]">
          <Target className="w-3 h-3 text-slate-400" />
          Módulo E1 Integrado
        </span>
        <span className="text-[10px] font-medium text-slate-400">
          Atualização contínua
        </span>
      </div>
    </div>
  );
}
