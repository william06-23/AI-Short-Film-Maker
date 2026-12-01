"use client";

import { useEffect, useState } from "react";

import { resolveMediaUrl } from "@/lib/local-media";

type ResolvedAudioProps = {
  src: string | null | undefined;
  className?: string;
  autoPlay?: boolean;
  controls?: boolean;
};

export function ResolvedAudio({
  src,
  className,
  autoPlay = false,
  controls = true,
}: ResolvedAudioProps) {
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

  if (!src || !resolved) {
    return (
      <div className="flex h-10 items-center rounded-lg border border-dashed border-border px-2 text-xs text-muted-foreground">
        {src ? "Loading audio…" : "No audio yet"}
      </div>
    );
  }

  return (
    <audio
      key={resolved}
      src={resolved}
      className={className}
      controls={controls}
      autoPlay={autoPlay}
    />
  );
}
