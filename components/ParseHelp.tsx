"use client";

import { useId, useState } from "react";
import type { TFunction } from "@/lib/i18n";
import { startParse, waitForParse } from "@/lib/client/products";
import { RequestError, toRequestError } from "@/lib/client/errors";
import { Alert, Button, Spinner } from "./ui";

export function ParseHelp({ t, title, file }: { t: TFunction; title: string; file?: File }) {
  const inputId = useId();
  const titleId = `${inputId}-title`;
  const [state, setState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [text, setText] = useState("");
  const [errorKey, setErrorKey] = useState<"parseError" | "parseLimit">("parseError");

  // Text already read from the uploaded file, so showing it again costs nothing.
  const [kept, setKept] = useState<{ file: File; text: string } | null>(null);
  const [showingKept, setShowingKept] = useState(false);
  const keptText = kept && kept.file === file ? kept.text : null;

  function onReuse(uploaded: File) {
    if (keptText === null) {
      void onFile(uploaded);
      return;
    }
    setText(keptText);
    setShowingKept(true);
    setState("ready");
  }

  async function onFile(chosen: File | undefined) {
    if (!chosen) return;
    setState("loading");
    setText("");
    setShowingKept(false);
    try {
      const job = await startParse(chosen);
      const parsed = await waitForParse(job.token, job.pollAfterMs);
      if (chosen === file) {
        setKept({ file: chosen, text: parsed });
        setShowingKept(true);
      }
      setText(parsed);
      setState("ready");
    } catch (error) {
      const requestError = error instanceof RequestError ? error : toRequestError(error);
      setErrorKey(requestError.code === "limit_reached" ? "parseLimit" : "parseError");
      setState("error");
    }
  }

  return (
    <div className="rounded-[12px] border border-dashed border-[color:var(--line-strong)] bg-[color:var(--sheet-soft)] p-3">
      <p id={titleId} className="text-sm font-semibold">{title}</p>
      <p className="mt-1 text-xs leading-relaxed text-[color:var(--muted)]">{t("parseHint")}</p>
      {file ? (
        <div className="mt-2">
          <Button small variant="secondary" aria-describedby={titleId} disabled={state === "loading" || (state === "ready" && showingKept)} onClick={() => onReuse(file)}>
            {t("parseReuseButton")}
          </Button>
        </div>
      ) : null}
      <label className="mt-2 block text-xs font-semibold" htmlFor={inputId}>{t("parseButton")}</label>
      <input
        id={inputId}
        className="mt-1 block w-full text-sm"
        type="file"
        accept="application/pdf,image/jpeg,image/png"
        onChange={(event) => {
          const chosen = event.target.files?.[0];
          event.target.value = "";
          void onFile(chosen);
        }}
      />
      {state === "loading" ? <div className="mt-2"><Spinner label={t("parseLoading")} /></div> : null}
      {state === "error" ? <div className="mt-2"><Alert tone="error">{t(errorKey)}</Alert></div> : null}
      {state === "ready" ? (
        <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap text-xs leading-relaxed">{text || t("parseEmpty")}</pre>
      ) : null}
      {state === "ready" ? (
        <div className="mt-2">
          <Button small variant="ghost" onClick={() => { setState("idle"); setText(""); }}>{t("parseClear")}</Button>
        </div>
      ) : null}
    </div>
  );
}
