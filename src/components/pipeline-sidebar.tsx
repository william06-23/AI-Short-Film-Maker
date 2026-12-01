"use client";

import { PIPELINE_STEPS } from "@/lib/steps";
import type { PipelineStepId } from "@/lib/types";
import { cn } from "@/lib/utils";

type PipelineSidebarProps = {
  activeStep: PipelineStepId;
  onSelectStep: (step: PipelineStepId) => void;
};

export function PipelineSidebar({
  activeStep,
  onSelectStep,
}: PipelineSidebarProps) {
  return (
    <aside className="flex h-full w-full flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground">
      <div className="border-b border-sidebar-border px-4 py-5">
        <p className="font-heading text-xl tracking-tight text-sidebar-foreground">
          Shortstage
        </p>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          ~10-minute short films
        </p>
      </div>

      <nav aria-label="Film pipeline" className="flex-1 overflow-y-auto px-2 py-3">
        <ol className="space-y-0.5">
          {PIPELINE_STEPS.map((step) => {
            const isActive = step.id === activeStep;

            return (
              <li key={step.id}>
                <button
                  type="button"
                  onClick={() => onSelectStep(step.id)}
                  className={cn(
                    "group flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2.5 text-left transition-colors",
                    isActive
                      ? "bg-sidebar-accent text-sidebar-accent-foreground"
                      : "hover:bg-sidebar-accent/70"
                  )}
                >
                  <span
                    className={cn(
                      "mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums transition-colors",
                      isActive
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground group-hover:bg-background"
                    )}
                  >
                    {step.number}
                  </span>
                  <span className="min-w-0">
                    <span className="block text-sm font-medium leading-snug">
                      {step.label}
                    </span>
                    <span className="mt-0.5 block text-[11px] leading-relaxed text-muted-foreground">
                      {step.summary}
                    </span>
                    {!step.ready && (
                      <span className="mt-1.5 inline-block text-[10px] font-medium uppercase tracking-[0.14em] text-amber-ink">
                        Coming next
                      </span>
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      <div className="border-t border-sidebar-border px-4 py-3 text-[11px] leading-relaxed text-muted-foreground">
        All five steps are live. Jump back anytime — later steps reuse earlier work.
      </div>
    </aside>
  );
}
