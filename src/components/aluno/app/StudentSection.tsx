import React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

interface StudentSectionProps {
  title: string;
  actionLabel?: string;
  actionHref?: string;
  children: React.ReactNode;
  className?: string;
}

export function StudentSection({
  title,
  actionLabel,
  actionHref,
  children,
  className = "",
}: StudentSectionProps) {
  return (
    <section className={`space-y-3 ${className}`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[20px] sm:text-[22px] font-bold tracking-tight text-[#07162F] leading-snug">
          {title}
        </h2>
        {actionLabel && actionHref && (
          <Link
            href={actionHref}
            className="inline-flex items-center gap-1 min-h-[44px] px-1 text-sm font-semibold text-[#6038E8] hover:text-[#7047F5] transition-colors rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6038E8]"
          >
            <span>{actionLabel}</span>
            <ArrowRight className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}
