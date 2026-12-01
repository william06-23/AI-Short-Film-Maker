"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  getAccessPassword,
  getVisitorFalKey,
  setAccessPassword,
  setVisitorFalKey,
} from "@/lib/fal-client";

export function FalKeyPanel() {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [falKey, setFalKey] = useState("");
  // Prefer BYOK so host fal spend stays the limited shared path.
  const [mode, setMode] = useState<"password" | "byok">("byok");

  useEffect(() => {
    const storedKey = getVisitorFalKey();
    const storedPassword = getAccessPassword();
    setFalKey(storedKey);
    setPassword(storedPassword);
    if (storedKey) setMode("byok");
    else if (storedPassword) setMode("password");
    else setMode("byok");
  }, []);

  const ready =
    mode === "byok" ? Boolean(falKey.trim()) : Boolean(password.trim());

  return (
    <div className="relative">
      <Button
        type="button"
        size="xs"
        variant="outline"
        onClick={() => setOpen((value) => !value)}
      >
        {ready
          ? mode === "byok"
            ? "Using your fal key"
            : "Host key (limited)"
          : "Unlock generate"}
      </Button>
      {open && (
        <div className="absolute top-full right-0 z-40 mt-2 w-80 rounded-xl border border-border/80 bg-card p-3 shadow-lg">
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            Prefer your own fal.ai key (unlimited for you). The access password
            unlocks a shared host key with a tight hourly quota.
          </p>

          <div className="mt-2 flex gap-1">
            <Button
              type="button"
              size="xs"
              variant={mode === "byok" ? "default" : "outline"}
              onClick={() => setMode("byok")}
            >
              My fal key
            </Button>
            <Button
              type="button"
              size="xs"
              variant={mode === "password" ? "default" : "outline"}
              onClick={() => setMode("password")}
            >
              Access password
            </Button>
          </div>

          {mode === "password" ? (
            <Input
              type="password"
              autoComplete="off"
              spellCheck={false}
              className="mt-2 h-8 text-xs"
              placeholder="Access password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          ) : (
            <Input
              type="password"
              autoComplete="off"
              spellCheck={false}
              className="mt-2 h-8 text-xs"
              placeholder="fal_…"
              value={falKey}
              onChange={(event) => setFalKey(event.target.value)}
            />
          )}

          <div className="mt-2 flex flex-wrap gap-1.5">
            <Button
              type="button"
              size="xs"
              onClick={() => {
                if (mode === "password") {
                  setAccessPassword(password);
                  setVisitorFalKey("");
                  setFalKey("");
                } else {
                  setVisitorFalKey(falKey);
                  setAccessPassword("");
                  setPassword("");
                }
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
                setPassword("");
                setFalKey("");
                setAccessPassword("");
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
