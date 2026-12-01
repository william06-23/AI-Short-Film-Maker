"use client";

import { setTestModeEnabled } from "@/lib/test-mode";
import { cn } from "@/lib/utils";

type TestModeToggleProps = {
  enabled: boolean;
  onChange: (enabled: boolean) => void;
};

export function TestModeToggle({ enabled, onChange }: TestModeToggleProps) {
  return (
    <label
      className={cn(
        "inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
        enabled
          ? "border-amber-ink/40 bg-accent text-foreground"
          : "border-border bg-background/80 text-muted-foreground hover:text-foreground"
      )}
    >
      <input
        type="checkbox"
        className="size-3.5 accent-[oklch(0.58_0.12_55)]"
        checked={enabled}
        onChange={(event) => {
          const next = event.target.checked;
          setTestModeEnabled(next);
          onChange(next);
        }}
      />
      Test mode
      {enabled ? " · generates instantly" : ""}
    </label>
  );
}
