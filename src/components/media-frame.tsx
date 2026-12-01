"use client";

import { isVideoUrl } from "@/lib/media";
import { cn } from "@/lib/utils";

type MediaFrameProps = {
  src: string | null | undefined;
  alt: string;
  className?: string;
  muted?: boolean;
  autoPlay?: boolean;
  controls?: boolean;
};

export function MediaFrame({
  src,
  alt,
  className,
  muted = true,
  autoPlay = false,
  controls = false,
}: MediaFrameProps) {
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

  if (isVideoUrl(src)) {
    return (
      <video
        src={src}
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
  return <img src={src} alt={alt} className={cn("object-cover", className)} />;
}
