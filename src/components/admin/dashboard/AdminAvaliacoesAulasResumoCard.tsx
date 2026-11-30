"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { Star, ArrowRight } from "lucide-react";

export function AdminAvaliacoesAulasResumoCard() {
  const [metricas, setMetricas] = useState<{
    total: number;
    mediaGeral: number;
    totalRequerAtencao: number;
    totalAnalisadas: number;
  }>({
    total: 0,
    mediaGeral: 0,
    totalRequerAtencao: 0,
    totalAnalisadas: 0,
  });

  useEffect(() => {
    async function fetchMetricas() {
      try {
        const res = await fetch("/api/admin/avaliacoes-aulas");
        if (res.ok) {
          const json = await res.json();
          if (json.success && json.metricas) {
            setMetricas({
              total: json.metricas.totalValidas || 0,
              mediaGeral: json.metricas.mediaGeral || 0,
              totalRequerAtencao: json.metricas.totalRequerAtencao || 0,
              totalAnalisadas: json.metricas.totalAnalisadas || 0,
            });
          }
        }
      } catch (err) {
        console.warn("[AdminAvaliacoesAulasResumoCard] Erro ao carregar métricas:", err);
      }
    }
    fetchMetricas();
  }, []);

  return (
    <div className="bg-white rounded-3xl p-5 border border-slate-200/80 shadow-xs flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <div className="rounded-xl bg-amber-100 p-2 text-amber-700">
              <Star className="h-4 w-4 fill-amber-500 text-amber-600" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900 tracking-tight">
                Satisfação Pós-Aula
              </h3>
              <p className="text-xs text-slate-500">Avaliações de 1 a 5 estrelas</p>
            </div>
          </div>

          <Link
            href="/admin/avaliacoes-aulas"
            className="text-xs font-bold text-purple-700 hover:text-purple-900 inline-flex items-center gap-1"
          >
            <span>Ver todas</span>
            <ArrowRight className="h-3 w-3" />
          </Link>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-3 text-center">
          <div className="p-2.5 rounded-2xl bg-amber-50/60 border border-amber-100">
            <span className="text-[10px] font-bold text-amber-800 uppercase block">Média</span>
            <span className="text-lg font-black text-amber-950 mt-0.5 block">
              {metricas.mediaGeral > 0 ? metricas.mediaGeral.toFixed(1) : "—"}
            </span>
          </div>

          <div className="p-2.5 rounded-2xl bg-slate-50 border border-slate-100">
            <span className="text-[10px] font-bold text-slate-500 uppercase block">Total</span>
            <span className="text-lg font-black text-slate-900 mt-0.5 block">
              {metricas.total}
            </span>
          </div>

          <div className={`p-2.5 rounded-2xl border ${
            metricas.totalRequerAtencao > 0
              ? "bg-rose-50 border-rose-200 text-rose-900"
              : "bg-slate-50 border-slate-100 text-slate-700"
          }`}>
            <span className="text-[10px] font-bold uppercase block">Atenção</span>
            <span className={`text-lg font-black mt-0.5 block ${
              metricas.totalRequerAtencao > 0 ? "text-rose-600" : "text-slate-600"
            }`}>
              {metricas.totalRequerAtencao}
            </span>
          </div>
        </div>
      </div>

      <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
        <span>Analisadas: <strong className="text-slate-700">{metricas.totalAnalisadas}</strong></span>
        <span className="text-[11px] text-purple-600 font-semibold">Feedbacks dos alunos</span>
      </div>
    </div>
  );
}
