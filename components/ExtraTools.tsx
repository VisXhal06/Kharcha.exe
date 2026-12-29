"use client";

import { useEffect, useRef, useState } from "react";
import type { BillFields, Language, SavingsInput, Utility } from "@/lib/contracts";
import { LANGUAGES, type TFunction } from "@/lib/i18n";
import {
  requestCowork,
  requestCoworkConfig,
  requestShareNote,
  requestTranslate,
  startDub,
  waitForDub,
  type CheckedReply,
} from "@/lib/client/products";
import { RequestError, toRequestError } from "@/lib/client/errors";
import { Alert, Button, Spinner } from "./ui";

function Reply({ t, reply }: { t: TFunction; reply: CheckedReply }) {
  return (
    <div className="space-y-1" data-source={reply.source}>
      <span className="badge badge-review">{reply.source === "model" ? t("sourceModel") : t("sourceTemplate")}</span>
      <p className="text-sm leading-relaxed">{reply.text}</p>
    </div>
  );
}

export function ExtraTools({
  t,
  language,
  utility,
  oldBill,
  newBill,
  savings,
  text,
  speechToken,
}: {
  t: TFunction;
  language: Language;
  utility: Utility;
  oldBill: BillFields;
  newBill: BillFields;
  savings: SavingsInput | null;
  text: string;
  speechToken: string | null;
}) {
  const others = LANGUAGES.filter((item) => item.code !== language);
  const [target, setTarget] = useState<Language>(others[0]?.code ?? "en-IN");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [translated, setTranslated] = useState("");
  const [note, setNote] = useState<CheckedReply | null>(null);
  const [cowork, setCowork] = useState<CheckedReply | null>(null);
  const [question, setQuestion] = useState("");
  const [dubUrl, setDubUrl] = useState<string | null>(null);
  const [helperReady, setHelperReady] = useState(false);
  const dubUrlRef = useRef<string | null>(null);

  useEffect(() => {
    requestCoworkConfig().then(setHelperReady).catch(() => setHelperReady(false));
    return () => {
      if (dubUrlRef.current) URL.revokeObjectURL(dubUrlRef.current);
    };
  }, []);

  async function run(name: string, work: () => Promise<void>) {
    setBusy(name);
    setError(null);
    try {
      await work();
    } catch (caught) {
      const requestError = caught instanceof RequestError ? caught : toRequestError(caught);
      setError(requestError.code === "limit_reached" ? t("extraLimit") : t("extraError"));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mt-4 space-y-3 border-t border-dashed border-[color:var(--line-strong)] pt-3.5" data-testid="extra-tools">
      <h3 className="text-sm font-bold">{t("extraToolsTitle")}</h3>
      <p className="text-xs leading-relaxed text-[color:var(--muted)]">{t("extraToolsSubtitle")}</p>

      {speechToken ? (
        <div className="space-y-2">
          <label className="block text-xs font-semibold" htmlFor="translate-target">{t("translateTarget")}</label>
          <select
            id="translate-target"
            className="w-full rounded-[10px] border border-[color:var(--line)] bg-white px-3 py-2 text-sm"
            value={target}
            onChange={(event) => setTarget(event.target.value as Language)}
          >
            {others.map((item) => (
              <option key={item.code} value={item.code}>{t(item.nativeName)}</option>
            ))}
          </select>
          <Button
            small
            variant="secondary"
            disabled={busy !== null}
            onClick={() => run("translate", async () => {
              const reply = await requestTranslate({ text, language, target, speechToken });
              setTranslated(reply.text);
            })}
          >
            {busy === "translate" ? t("translateLoading") : t("translateButton")}
          </Button>
          {translated ? <p className="text-sm leading-relaxed" lang={target}>{translated}</p> : null}
          <Button
            small
            variant="secondary"
            disabled={busy !== null}
            onClick={() => run("dub", async () => {
              const job = await startDub({ text, language, target, speechToken });
              const blob = await waitForDub(job.token, job.pollAfterMs);
              if (dubUrlRef.current) URL.revokeObjectURL(dubUrlRef.current);
              const url = URL.createObjectURL(blob);
              dubUrlRef.current = url;
              setDubUrl(url);
            })}
          >
            {busy === "dub" ? t("dubLoading") : t("dubButton")}
          </Button>
          <p className="text-xs text-[color:var(--muted)]">{t("dubHint")}</p>
          {dubUrl ? <audio controls src={dubUrl} aria-label={t("dubAudioLabel")} className="audio-player" /> : null}
        </div>
      ) : null}

      <Button
        small
        variant="secondary"
        disabled={busy !== null}
        onClick={() => run("note", async () => {
          setNote(await requestShareNote({
            oldBill, newBill, savings: savings ?? undefined, language, utility,
          }));
        })}
      >
        {busy === "note" ? t("shareNoteLoading") : t("shareNoteButton")}
      </Button>
      {note ? <Reply t={t} reply={note} /> : null}

      {helperReady ? (
        <div className="space-y-2">
          <label className="block text-xs font-semibold" htmlFor="cowork-question">{t("coworkTitle")}</label>
          <input
            id="cowork-question"
            className="w-full rounded-[10px] border border-[color:var(--line)] bg-white px-3 py-2 text-sm"
            value={question}
            maxLength={300}
            placeholder={t("coworkPlaceholder")}
            aria-describedby="cowork-privacy"
            onChange={(event) => setQuestion(event.target.value)}
          />
          <p id="cowork-privacy" className="text-xs text-[color:var(--muted)]">{t("coworkPrivacy")}</p>
          <Button
            small
            variant="secondary"
            disabled={busy !== null || !question.trim()}
            onClick={() => run("cowork", async () => {
              setCowork(null);
              setCowork(await requestCowork({
                context: { oldBill, newBill, savings: savings ?? undefined, language, utility },
                question: question.trim(),
              }));
            })}
          >
            {busy === "cowork" ? t("coworkLoading") : t("coworkAsk")}
          </Button>
          {cowork ? <Reply t={t} reply={cowork} /> : null}
        </div>
      ) : null}

      {busy ? <Spinner label={t("extraWorking")} /> : null}
      {error ? <Alert tone="error">{error}</Alert> : null}
    </div>
  );
}
