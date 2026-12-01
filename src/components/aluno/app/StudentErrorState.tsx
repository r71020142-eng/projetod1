import React from "react";
import { AlertCircle, RotateCcw } from "lucide-react";

interface StudentErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
}

export function StudentErrorState({
  title = "Não foi possível carregar",
  message,
  onRetry,
}: StudentErrorStateProps) {
  return (
    <div
      role="alert"
      className="student-surface-card p-6 text-center space-y-3 max-w-md mx-auto my-8"
    >
      <div className="w-12 h-12 mx-auto rounded-2xl bg-red-50 text-[#D92D20] flex items-center justify-center">
        <AlertCircle className="w-6 h-6" strokeWidth={1.75} aria-hidden="true" />
      </div>
      <h2 className="text-lg font-bold text-[#07162F]">{title}</h2>
      <p className="text-sm text-[#667085]">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-[16px] bg-[#6038E8] hover:bg-[#7047F5] text-white text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6038E8]"
        >
          <RotateCcw className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          <span>Tentar novamente</span>
        </button>
      )}
    </div>
  );
}
