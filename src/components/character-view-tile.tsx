"use client";

import { Download } from "lucide-react";

type CharacterViewTileProps = {
  src: string | null;
  label: string;
  fileName: string;
  compact?: boolean;
  loading?: boolean;
};

export function CharacterViewTile({
  src,
  label,
  fileName,
  compact = false,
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
      className={`group relative overflow-hidden rounded-lg border border-border/70 bg-muted/30 ${
        compact ? "aspect-square" : "aspect-[3/4] max-h-40"
      }`}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={label}
          className="size-full object-cover"
        />
      ) : (
        <div className="flex size-full items-center justify-center text-[10px] uppercase tracking-[0.14em] text-muted-foreground">
          {loading ? "…" : label}
        </div>
      )}

      {src && (
        <button
          type="button"
          aria-label={`Download ${label}`}
          onClick={handleDownload}
          className="absolute top-1.5 right-1.5 inline-flex size-7 items-center justify-center rounded-md border border-border/80 bg-background/90 text-foreground opacity-0 shadow-sm transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
        >
          <Download className="size-3.5" />
        </button>
      )}
    </div>
  );
}
