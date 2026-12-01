"use client";

import { Download } from "lucide-react";

import { cn } from "@/lib/utils";

type CharacterViewTileProps = {
  src: string | null;
  label: string;
  fileName: string;
  size?: "xs" | "sm" | "md";
  loading?: boolean;
};

const sizeClass = {
  xs: "h-14 w-11",
  sm: "h-20 w-16",
  md: "h-28 w-20",
} as const;

export function CharacterViewTile({
  src,
  label,
  fileName,
  size = "sm",
  loading = false,
}: CharacterViewTileProps) {
  function handleDownload() {
    if (!src) return;
    const link = document.createElement("a");
    link.href = src;
    link.download = fileName;
    link.click();
  }

  return (
    <div
      className={cn(
        "group relative shrink-0 overflow-hidden rounded-md border border-border/70 bg-muted/30",
        sizeClass[size]
      )}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt={label} className="size-full object-cover" />
      ) : (
        <div className="flex size-full items-center justify-center text-[9px] uppercase tracking-[0.12em] text-muted-foreground">
          {loading ? "…" : label}
        </div>
      )}

      {src && (
        <button
          type="button"
          aria-label={`Download ${label}`}
          onClick={handleDownload}
          className="absolute top-0.5 right-0.5 inline-flex size-5 items-center justify-center rounded border border-border/80 bg-background/90 text-foreground opacity-0 shadow-sm transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
        >
          <Download className="size-3" />
        </button>
      )}
    </div>
  );
}
