"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  confirmGenerateAccess,
  getAccessPassword,
  getVisitorFalKey,
  publishAccessNotice,
  setAccessPassword,
  setVisitorFalKey,
  subscribeGenerateAccess,
} from "@/lib/fal-client";

export function FalKeyPanel() {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [falKey, setFalKey] = useState("");
  const [mode, setMode] = useState<"password" | "byok">("password");
  const [savedPassword, setSavedPassword] = useState(false);
  const [savedKey, setSavedKey] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const buttonRef = useRef<HTMLDivElement>(null);
  const [anchor, setAnchor] = useState<{ top: number; right: number } | null>(
    null
  );

  useEffect(() => {
    const storedKey = getVisitorFalKey();
    const storedPassword = getAccessPassword();
    setFalKey(storedKey);
    setPassword(storedPassword);
    setSavedKey(Boolean(storedKey));
    setSavedPassword(Boolean(storedPassword));
    if (storedPassword) setMode("password");
    else if (storedKey) setMode("byok");
    else setMode("password");
    if (storedPassword || storedKey) {
      void confirmGenerateAccess(storedPassword, storedKey).then((result) => {
        if (result.ok) return;
        setSavedPassword(false);
        setSavedKey(false);
        setNotice(result.message);
        setAccessPassword("");
        setVisitorFalKey("");
        publishAccessNotice({ ok: false, message: result.message });
      });
    }
    return subscribeGenerateAccess((detail) => {
      if (detail && detail.ok === false) return;
      setSavedKey(Boolean(getVisitorFalKey()));
      setSavedPassword(Boolean(getAccessPassword()));
    });
  }, []);

  useEffect(() => {
    if (!open) return;
    function place() {
      const rect = buttonRef.current?.getBoundingClientRect();
      if (!rect) return;
      setAnchor({
        top: rect.bottom + 8,
        right: Math.max(8, window.innerWidth - rect.right),
      });
    }
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);

  const unlocked = savedKey || savedPassword;

  return (
    <div className="relative" ref={buttonRef}>
      <Button
        type="button"
        size="xs"
        variant="outline"
        onClick={() => setOpen((value) => !value)}
      >
        {unlocked
          ? savedKey
            ? "Using your fal key"
            : "Host key unlocked"
          : "Unlock generate"}
      </Button>
      {open &&
        anchor &&
        createPortal(
        <div
          className="fixed z-[200] w-80 rounded-xl border border-border/80 bg-card p-3 shadow-lg"
          style={{ top: anchor.top, right: anchor.right }}
        >
          <p className="text-[11px] text-muted-foreground">
            Host password or your fal key. Session only.
          </p>

          <div className="mt-2 flex gap-1">
            <Button
              type="button"
              size="xs"
              variant={mode === "password" ? "default" : "outline"}
              onClick={() => setMode("password")}
            >
              Access password
            </Button>
            <Button
              type="button"
              size="xs"
              variant={mode === "byok" ? "default" : "outline"}
              onClick={() => setMode("byok")}
            >
              My fal key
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

          {notice ? (
            <p className="mt-2 text-xs text-destructive">{notice}</p>
          ) : null}

          <div className="mt-2 flex flex-wrap gap-1.5">
            <Button
              type="button"
              size="xs"
              disabled={checking}
              onClick={() => {
                void (async () => {
                  setChecking(true);
                  const nextPassword = mode === "password" ? password : "";
                  const nextKey = mode === "byok" ? falKey : "";
                  const result = await confirmGenerateAccess(
                    nextPassword,
                    nextKey
                  );
                  setChecking(false);
                  if (!result.ok) {
                    setNotice(result.message);
                    setSavedPassword(false);
                    setSavedKey(false);
                    publishAccessNotice({
                      ok: false,
                      message: result.message,
                    });
                    return;
                  }
                  setNotice(null);
                  if (mode === "password") {
                    setVisitorFalKey("");
                    setFalKey("");
                    setAccessPassword(password);
                  } else {
                    setAccessPassword("");
                    setPassword("");
                    setVisitorFalKey(falKey);
                  }
                  setOpen(false);
                })();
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
        </div>,
          document.body
        )}
    </div>
  );
}
