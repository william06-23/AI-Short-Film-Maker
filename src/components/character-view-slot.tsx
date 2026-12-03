"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";
import { Download, ImagePlus, LoaderCircle, Sparkles, X } from "lucide-react";

import { useImageLightbox } from "@/components/image-lightbox";
import { Button } from "@/components/ui/button";
import { resolveMediaUrl } from "@/lib/local-media";
import { cn } from "@/lib/utils";

type CharacterViewSlotProps = {
  src: string | null;
  label: string;
  fileName: string;
  loading?: boolean;
  disabled?: boolean;
  onUpload: (file: File) => void;
  onClear: () => void;
  onGenerate?: () => void;
};

export function CharacterViewSlot({
  src,
  label,
  fileName,
  loading = false,
  disabled = false,
  onUpload,
  onClear,
  onGenerate,
}: CharacterViewSlotProps) {
  const { openImage } = useImageLightbox();
  const fileRef = useRef<HTMLInputElement>(null);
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
    <div className="min-w-0 flex-1 space-y-1.5">
      <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">
        {label}
      </p>
      <div
        className={cn(
          "group relative aspect-[3/4] w-full overflow-hidden rounded-xl border border-border/80 bg-muted/25",
          resolved && !loading && "cursor-zoom-in"
        )}
        role={resolved && !loading ? "button" : undefined}
        tabIndex={resolved && !loading ? 0 : undefined}
        title={resolved ? "Click to enlarge" : undefined}
        onClick={() => {
          if (src && resolved && !loading) openImage(src, label);
        }}
        onKeyDown={(event) => {
          if (
            (event.key === "Enter" || event.key === " ") &&
            src &&
            resolved &&
            !loading
          ) {
            event.preventDefault();
            openImage(src, label);
          }
        }}
      >
        {loading ? (
          <div className="flex size-full flex-col items-center justify-center gap-2 text-muted-foreground">
            <LoaderCircle className="size-5 animate-spin" />
            <span className="text-[11px]">Generating…</span>
          </div>
        ) : resolved ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={resolved} alt={label} className="size-full object-cover" />
        ) : (
          <div className="flex size-full flex-col items-center justify-center gap-1 px-2 text-center text-muted-foreground">
            <ImagePlus className="size-5 opacity-70" />
            <span className="text-[11px]">Upload or generate</span>
          </div>
        )}

        {resolved && !loading ? (
          <button
            type="button"
            aria-label={`Download ${label}`}
            onClick={handleDownload}
            className="absolute top-1.5 right-1.5 inline-flex size-7 items-center justify-center rounded-md border border-border/80 bg-background/90 text-foreground opacity-0 shadow-sm transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
          >
            <Download className="size-3.5" />
          </button>
        ) : null}
      </div>

      <div className="flex flex-wrap gap-1">
        <Button
          type="button"
          size="xs"
          variant="outline"
          disabled={disabled || loading}
          onClick={() => fileRef.current?.click()}
        >
          <ImagePlus />
          {src ? "Replace" : "Upload"}
        </Button>
        {src ? (
          <Button
            type="button"
            size="xs"
            variant="ghost"
            disabled={disabled || loading}
            onClick={onClear}
          >
            <X />
            Clear
          </Button>
        ) : onGenerate ? (
          <Button
            type="button"
            size="xs"
            variant="ghost"
            disabled={disabled || loading}
            onClick={onGenerate}
          >
            <Sparkles />
            Gen
          </Button>
        ) : null}
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) onUpload(file);
          event.target.value = "";
        }}
      />
    </div>
  );
}
