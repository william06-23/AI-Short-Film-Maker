"use client";

import { useEffect, useState } from "react";

import { useImageLightbox } from "@/components/image-lightbox";
import { isVideoUrl } from "@/lib/media";
import {
  getStoredMedia,
  isLocalMediaRef,
  resolveMediaUrl,
} from "@/lib/local-media";
import { cn } from "@/lib/utils";

type MediaFrameProps = {
  src: string | null | undefined;
  alt: string;
  className?: string;
  muted?: boolean;
  autoPlay?: boolean;
  controls?: boolean;
  /** When true (default), still images open in the lightbox on click. */
  enlargeOnClick?: boolean;
};

export function MediaFrame({
  src,
  alt,
  className,
  muted = true,
  autoPlay = false,
  controls = false,
  enlargeOnClick = true,
}: MediaFrameProps) {
  const { openImage } = useImageLightbox();
  const [resolved, setResolved] = useState<string | null>(null);
  const [asVideo, setAsVideo] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setResolved(null);
    setAsVideo(false);
    void (async () => {
      try {
        if (src && isLocalMediaRef(src)) {
          const stored = await getStoredMedia(src);
          if (!cancelled && stored?.mimeType.startsWith("video/")) {
            setAsVideo(true);
          }
        } else if (isVideoUrl(src)) {
          if (!cancelled) setAsVideo(true);
        }
        const url = await resolveMediaUrl(src);
        if (!cancelled) setResolved(url);
      } catch {
        if (!cancelled) setResolved(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [src]);

  if (!src) {
    return (
      <div
        className={cn(
          "flex items-center justify-center bg-muted/30 text-xs text-muted-foreground",
          className
        )}
      >
        Empty
      </div>
    );
  }

  if (!resolved) {
    return (
      <div
        className={cn(
          "flex items-center justify-center bg-muted/30 text-xs text-muted-foreground",
          className
        )}
      >
        Loading…
      </div>
    );
  }

  if (asVideo || isVideoUrl(resolved)) {
    return (
      <video
        src={resolved}
        className={cn("object-cover", className)}
        muted={muted}
        autoPlay={autoPlay}
        controls={controls}
        playsInline
        loop={autoPlay}
      />
    );
  }

  // eslint-disable-next-line @next/next/no-img-element
  return (
    <img
      src={resolved}
      alt={alt}
      role={enlargeOnClick ? "button" : undefined}
      tabIndex={enlargeOnClick ? 0 : undefined}
      title={enlargeOnClick ? "Click to enlarge" : undefined}
      className={cn(
        "object-cover",
        enlargeOnClick && "cursor-zoom-in",
        className
      )}
      onClick={
        enlargeOnClick
          ? () => {
              if (src) openImage(src, alt);
            }
          : undefined
      }
      onKeyDown={
        enlargeOnClick
          ? (event) => {
              if ((event.key === "Enter" || event.key === " ") && src) {
                event.preventDefault();
                openImage(src, alt);
              }
            }
          : undefined
      }
    />
  );
}
