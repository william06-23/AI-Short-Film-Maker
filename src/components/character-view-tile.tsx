"use client";

import { useEffect, useState, type MouseEvent } from "react";
import { Download } from "lucide-react";

import { useImageLightbox } from "@/components/image-lightbox";
import { resolveMediaUrl } from "@/lib/local-media";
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
  const { openImage } = useImageLightbox();
  const [resolved, setResolved] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setResolved(null);
    void resolveMediaUrl(src).then((url) => {
      if (!cancelled) setResolved(url);
    });
    return () => {
      cancelled = true;
    };
  }, [src]);

  function handleDownload(event: MouseEvent) {
    event.stopPropagation();
    if (!resolved) return;
    const link = document.createElement("a");
    link.href = resolved;
    link.download = fileName;
    link.click();
  }

  return (
    <div
      className={cn(
        "group relative shrink-0 overflow-hidden rounded-md border border-border/70 bg-muted/30",
        sizeClass[size],
        resolved && "cursor-zoom-in"
      )}
      role={resolved ? "button" : undefined}
      tabIndex={resolved ? 0 : undefined}
      title={resolved ? "Click to enlarge" : undefined}
      onClick={() => {
        if (src && resolved) openImage(src, label);
      }}
      onKeyDown={(event) => {
        if ((event.key === "Enter" || event.key === " ") && src && resolved) {
          event.preventDefault();
          openImage(src, label);
        }
      }}
    >
      {resolved ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={resolved} alt={label} className="size-full object-cover" />
      ) : (
        <div className="flex size-full items-center justify-center text-[9px] uppercase tracking-[0.12em] text-muted-foreground">
          {loading || src ? "…" : label}
        </div>
      )}

      {resolved && (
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
