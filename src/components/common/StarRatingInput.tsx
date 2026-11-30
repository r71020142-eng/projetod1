"use client";

import React, { useState, useRef, KeyboardEvent } from "react";
import { Star } from "lucide-react";

export interface StarRatingInputProps {
  value: number; // 1 a 5 (ou 0 quando não selecionado)
  onChange: (value: number) => void;
  disabled?: boolean;
  size?: "sm" | "md" | "lg";
  label?: string;
  showLabels?: boolean;
  className?: string;
}

const STAR_LABELS: Record<number, string> = {
  1: "1 estrela — Muito insatisfeito",
  2: "2 estrelas — Insatisfeito",
  3: "3 estrelas — Regular",
  4: "4 estrelas — Bom",
  5: "5 estrelas — Excelente",
};

export function StarRatingInput({
  value,
  onChange,
  disabled = false,
  size = "md",
  label = "Avaliação de 1 a 5 estrelas",
  showLabels = true,
  className = "",
}: StarRatingInputProps) {
  const [hoverValue, setHoverValue] = useState<number | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const starSizes = {
    sm: "h-6 w-6",
    md: "h-8 w-8",
    lg: "h-10 w-10",
  };

  const currentDisplayValue = hoverValue ?? value;

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>, starIndex: number) => {
    if (disabled) return;

    let nextValue = value;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") {
      e.preventDefault();
      nextValue = Math.min(5, (value || starIndex) + 1);
    } else if (e.key === "ArrowLeft" || e.key === "ArrowDown") {
      e.preventDefault();
      nextValue = Math.max(1, (value || starIndex) - 1);
    } else if (e.key === "Home") {
      e.preventDefault();
      nextValue = 1;
    } else if (e.key === "End") {
      e.preventDefault();
      nextValue = 5;
    } else if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      nextValue = starIndex;
    } else {
      return;
    }

    onChange(nextValue);

    // Foca o botão selecionado
    const buttons = containerRef.current?.querySelectorAll<HTMLButtonElement>('button[role="radio"]');
    if (buttons && buttons[nextValue - 1]) {
      buttons[nextValue - 1].focus();
    }
  };

  return (
    <div className={`space-y-2 ${className}`}>
      <div
        ref={containerRef}
        role="radiogroup"
        aria-label={label}
        aria-required="true"
        className="flex items-center gap-1 sm:gap-2"
        onMouseLeave={() => setHoverValue(null)}
      >
        {[1, 2, 3, 4, 5].map((starIndex) => {
          const isFilled = starIndex <= currentDisplayValue;
          const isSelected = starIndex === value;

          return (
            <button
              key={`star-${starIndex}`}
              type="button"
              role="radio"
              aria-checked={isSelected}
              aria-label={`${starIndex} de 5 estrelas: ${STAR_LABELS[starIndex]}`}
              tabIndex={isSelected || (value === 0 && starIndex === 1) ? 0 : -1}
              disabled={disabled}
              onClick={() => {
                if (!disabled) {
                  onChange(starIndex);
                }
              }}
              onMouseEnter={() => {
                if (!disabled) {
                  setHoverValue(starIndex);
                }
              }}
              onKeyDown={(e) => handleKeyDown(e, starIndex)}
              className={`
                group relative flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl p-1.5
                transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-2
                ${disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:scale-110 active:scale-95"}
              `}
            >
              <Star
                className={`
                  ${starSizes[size]} transition-colors duration-150
                  ${
                    isFilled
                      ? "fill-amber-400 text-amber-400 filter drop-shadow-sm"
                      : "fill-transparent text-slate-300 group-hover:text-amber-300"
                  }
                `}
              />
            </button>
          );
        })}
      </div>

      {showLabels && (
        <div className="min-h-[20px] text-xs font-semibold text-slate-600 transition-opacity">
          {currentDisplayValue > 0 ? (
            <span className="text-amber-700">
              {STAR_LABELS[currentDisplayValue]}
            </span>
          ) : (
            <span className="text-slate-400">Toque ou use as setas para avaliar de 1 a 5 estrelas</span>
          )}
        </div>
      )}
    </div>
  );
}
