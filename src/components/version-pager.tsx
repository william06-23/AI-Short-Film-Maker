"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";

import { Button } from "@/components/ui/button";

type VersionPagerProps = {
  index: number;
  count: number;
  onPrev: () => void;
  onNext: () => void;
  className?: string;
};

export function VersionPager({
  index,
  count,
  onPrev,
  onNext,
  className,
}: VersionPagerProps) {
  if (count <= 1) return null;

  return (
    <div className={className ?? "inline-flex items-center gap-1"}>
      <Button
        type="button"
        size="icon-xs"
        variant="outline"
        aria-label="Previous version"
        disabled={index <= 0}
        onClick={(event) => {
          event.stopPropagation();
          onPrev();
        }}
      >
        <ChevronLeft />
      </Button>
      <span className="min-w-12 text-center text-[11px] tabular-nums text-muted-foreground">
        {index + 1} / {count}
      </span>
      <Button
        type="button"
        size="icon-xs"
        variant="outline"
        aria-label="Next version"
        disabled={index >= count - 1}
        onClick={(event) => {
          event.stopPropagation();
          onNext();
        }}
      >
        <ChevronRight />
      </Button>
    </div>
  );
}
