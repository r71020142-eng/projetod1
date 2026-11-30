import React from "react";
import Link from "next/link";
import { Sparkles, ArrowRight, Clock } from "lucide-react";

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
    <div className="bg-card border-2 border-primary/20 rounded-xl p-4 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
      <div className="space-y-1">
        <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary">
          <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Prática recomendada para você</span>
          {sequenciaDias > 1 && (
            <span className="text-[10px] bg-amber-500/10 text-amber-600 px-2 py-0.5 rounded-full font-semibold">
              🔥 {sequenciaDias} dias seguidos
            </span>
          )}
        </div>

        {atividade ? (
          <div>
            <div className="flex items-center gap-2">
              <span className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-primary/10 text-primary">
                {atividade.nivel}
              </span>
              <span className="text-xs text-muted-foreground font-medium">
                {atividade.categoria}
              </span>
            </div>
            <h4 className="font-bold text-sm text-foreground line-clamp-1 mt-0.5">
              {atividade.titulo}
            </h4>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            Você tem {totalPendentes} atividade(s) pendente(s) na biblioteca.
          </p>
        )}

        <div className="text-[11px] text-muted-foreground flex items-center gap-3 pt-0.5">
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
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-bold rounded-lg transition-colors shadow-sm min-h-[40px] w-full sm:w-auto"
        >
          Continuar Praticando
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </Link>
      </div>
    </div>
  );
}
