"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getVisitorFalKey, setVisitorFalKey } from "@/lib/fal-client";

export function FalKeyPanel() {
  const [open, setOpen] = useState(false);
  const [falKey, setFalKey] = useState("");

  useEffect(() => {
    setFalKey(getVisitorFalKey());
  }, []);

  const ready = Boolean(falKey.trim());

  return (
    <div className="relative">
      <Button
        type="button"
        size="xs"
        variant="outline"
        onClick={() => setOpen((value) => !value)}
      >
        {ready ? "Using your fal key" : "Unlock generate"}
      </Button>
      {open && (
        <div className="absolute top-full right-0 z-40 mt-2 w-80 rounded-xl border border-border/80 bg-card p-3 shadow-lg">
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            Paste your fal.ai API key to generate. It stays in this browser
            session only and is sent only to Shortstage’s generate routes — never
            stored on the server.
          </p>

          <Input
            type="password"
            autoComplete="off"
            spellCheck={false}
            className="mt-2 h-8 text-xs"
            placeholder="fal_…"
            value={falKey}
            onChange={(event) => setFalKey(event.target.value)}
          />

          <div className="mt-2 flex flex-wrap gap-1.5">
            <Button
              type="button"
              size="xs"
              onClick={() => {
                setVisitorFalKey(falKey);
                setOpen(false);
              }}
            >
              Save for this session
            </Button>
            <Button
              type="button"
              size="xs"
              variant="ghost"
              onClick={() => {
                setFalKey("");
                setVisitorFalKey("");
              }}
            >
              Clear
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
