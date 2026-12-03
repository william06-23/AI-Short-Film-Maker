import { PIPELINE_STEPS } from "@/lib/steps";
import type { PipelineStepId } from "@/lib/types";

type StepPlaceholderProps = {
  stepId: PipelineStepId;
};

export function StepPlaceholder({ stepId }: StepPlaceholderProps) {
  const step = PIPELINE_STEPS.find((item) => item.id === stepId);

  if (!step) return null;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-3 py-10">
      <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-amber-ink">
        Step {step.number}
      </p>
      <h1 className="font-heading text-3xl tracking-tight sm:text-4xl">
        {step.label}
      </h1>
      <p className="text-sm text-muted-foreground">{step.summary}</p>
    </div>
  );
}
