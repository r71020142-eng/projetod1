import React from "react";
import Link from "next/link";
import { BookOpen, ArrowRight, Clock } from "lucide-react";

interface CompactPraticaRecomendadaProps {
  atividade?: {
    id: string;
    titulo: string;
    nivel: string;
    categoria: string;
    tempoEstimadoMinutos?: number;
  } | null;
  totalPendentes: number;
  sequenciaDias?: number;
}

export function CompactPraticaRecomendadaCard({
  atividade,
  totalPendentes,
  sequenciaDias = 1,
}: CompactPraticaRecomendadaProps) {
  if (!atividade && totalPendentes === 0) {
    return null;
  }

  return (
    <div className="bg-white border border-[#5B2FE8]/20 rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 relative overflow-hidden">
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#5B2FE8]">
          <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Prática recomendada para você</span>
          {sequenciaDias > 1 && (
            <span className="text-[10px] bg-amber-500/10 text-amber-700 px-2 py-0.5 rounded-full font-semibold">
              🔥 {sequenciaDias} dias seguidos
            </span>
          )}
        </div>

        {atividade ? (
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-[#5B2FE8]/10 text-[#5B2FE8]">
                {atividade.nivel}
              </span>
              <span className="text-xs text-[#60708F] font-medium">
                {atividade.categoria}
              </span>
            </div>
            <h4 className="font-bold text-sm sm:text-base text-[#07132E] line-clamp-1 mt-1">
              {atividade.titulo}
            </h4>
          </div>
        ) : (
          <p className="text-xs text-[#60708F]">
            Você tem {totalPendentes} atividade(s) pendente(s) na biblioteca.
          </p>
        )}

        <div className="text-[11px] text-[#60708F] flex items-center gap-3 pt-0.5">
          <span>{totalPendentes} prática(s) pendente(s)</span>
          {atividade?.tempoEstimadoMinutos && (
            <span className="flex items-center gap-1">
              <Clock className="w-3 h-3" aria-hidden="true" />
              ~{atividade.tempoEstimadoMinutos} min
            </span>
          )}
        </div>
      </div>

      <div className="shrink-0 w-full sm:w-auto">
        <Link
          href={atividade ? `/aluno/atividades/${atividade.id}` : "/aluno/atividades"}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-[#5B2FE8] hover:bg-[#7047F5] text-white text-xs font-bold rounded-xl transition-all shadow-xs min-h-[44px] w-full sm:w-auto active:scale-[0.98]"
        >
          Continuar Praticando
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
