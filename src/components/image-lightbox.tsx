"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { X } from "lucide-react";

import { resolveMediaUrl } from "@/lib/local-media";

type LightboxContextValue = {
  openImage: (src: string, alt?: string) => void;
};

const LightboxContext = createContext<LightboxContextValue | null>(null);

export function useImageLightbox(): LightboxContextValue {
  const ctx = useContext(LightboxContext);
  if (!ctx) {
    return {
      openImage: (src: string) => {
        // Fallback when provider is missing — open in a new tab.
        void resolveMediaUrl(src).then((url) => {
          if (url) window.open(url, "_blank", "noopener,noreferrer");
        });
      },
    };
  }
  return ctx;
}

export function ImageLightboxProvider({ children }: { children: ReactNode }) {
  const [src, setSrc] = useState<string | null>(null);
  const [alt, setAlt] = useState("Enlarged image");
  const [resolved, setResolved] = useState<string | null>(null);

  const close = useCallback(() => {
    setSrc(null);
    setResolved(null);
  }, []);

  const openImage = useCallback((nextSrc: string, nextAlt = "Enlarged image") => {
    setAlt(nextAlt);
    setSrc(nextSrc);
  }, []);

  useEffect(() => {
    if (!src) {
      setResolved(null);
      return;
    }
    let cancelled = false;
    void resolveMediaUrl(src).then((url) => {
      if (!cancelled) setResolved(url);
    });
    return () => {
      cancelled = true;
    };
  }, [src]);

  useEffect(() => {
    if (!src) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [src, close]);

  return (
    <LightboxContext.Provider value={{ openImage }}>
      {children}
      {src && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={alt}
          className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm animate-in fade-in duration-150"
          onClick={close}
        >
          <button
            type="button"
            aria-label="Close enlarged image"
            className="absolute top-4 right-4 inline-flex size-10 items-center justify-center rounded-full border border-white/20 bg-black/50 text-white transition hover:bg-black/70"
            onClick={close}
          >
            <X className="size-5" />
          </button>
          {resolved ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={resolved}
              alt={alt}
              className="max-h-[92vh] max-w-[min(96vw,1200px)] object-contain shadow-2xl"
              onClick={(event) => event.stopPropagation()}
            />
          ) : (
            <p className="text-sm text-white/80">Loading…</p>
          )}
        </div>
      )}
    </LightboxContext.Provider>
  );
}
