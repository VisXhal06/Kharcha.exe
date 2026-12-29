"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import type { BillFields, Language, SavingsInput, Utility } from "@/lib/contracts";
import type { MessageKey, TFunction } from "@/lib/i18n";
import { requestExplain, requestSpeech } from "@/lib/client/api";
import { RequestError, toRequestError } from "@/lib/client/errors";
import { SAMPLE_NEW, SAMPLE_OLD, SAMPLE_SAVINGS_DEFAULT } from "@/lib/client/sample";
import { Alert, Button, Card, Spinner } from "./ui";

const ExtraTools = dynamic(() => import("./ExtraTools").then((mod) => mod.ExtraTools));

type ExplainState = "idle" | "loading" | "ready" | "error";
type AudioState = "idle" | "loading" | "ready" | "error";
type Source = "model" | "template" | "saved";

const BILL_KEYS: (keyof BillFields)[] = [
  "periodStart", "periodEnd", "billingDays", "units",
  "energyPaise", "fuelPaise", "dutyPaise", "fixedPaise", "otherPaise",
  "arrearsPaise", "creditsPaise", "totalPaise", "connectionKey",
];

function billsMatchSavedSample(oldBill: BillFields, newBill: BillFields): boolean {
  return BILL_KEYS.every(
    (key) => oldBill[key] === SAMPLE_OLD[key] && newBill[key] === SAMPLE_NEW[key],
  );
}

function savingsMatchSavedSample(savings: SavingsInput | null): boolean {
  return (
    savings !== null &&
    savings.watts === SAMPLE_SAVINGS_DEFAULT.watts &&
    savings.quantity === SAMPLE_SAVINGS_DEFAULT.quantity &&
    savings.fewerHoursPerDay === SAMPLE_SAVINGS_DEFAULT.fewerHoursPerDay &&
    savings.days === SAMPLE_SAVINGS_DEFAULT.days
  );
}

export function ListenPanel({
  t,
  language,
  utility,
  isSample,
  oldBill,
  newBill,
  savings,
}: {
  t: TFunction;
  language: Language;
  utility: Utility;
  isSample: boolean;
  oldBill: BillFields;
  newBill: BillFields;
  savings: SavingsInput | null;
}) {
  const [explainState, setExplainState] = useState<ExplainState>("idle");
  const [text, setText] = useState("");
  const [source, setSource] = useState<Source | null>(null);
  const [speechToken, setSpeechToken] = useState<string | null>(null);
  const [explainErrorKey, setExplainErrorKey] = useState<MessageKey>("explainError");
  const [isFallback, setIsFallback] = useState(false);
  const [audioState, setAudioState] = useState<AudioState>("idle");
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioErrorKey, setAudioErrorKey] = useState<MessageKey | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [savingsChanged, setSavingsChanged] = useState(false);
  const [extraToolsOpen, setExtraToolsOpen] = useState(false);
  const explainStateRef = useRef<ExplainState>("idle");

  const explainAbortRef = useRef<AbortController | null>(null);
  const speechAbortRef = useRef<AbortController | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const pendingPlayRef = useRef(false);
  const audioUrlRef = useRef<string | null>(null);
  const firstSavingsRender = useRef(true);
  const savingsKey = JSON.stringify(savings);

  function revokeAudio() {
    speechAbortRef.current?.abort();
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    setAudioUrl(null);
    setAudioState("idle");
    setAudioErrorKey(null);
    setIsPlaying(false);
    pendingPlayRef.current = false;
  }

  useEffect(() => {
    return () => {
      explainAbortRef.current?.abort();
      speechAbortRef.current?.abort();
      if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
    };
  }, []);

  useEffect(() => {
    explainStateRef.current = explainState;
  }, [explainState]);

  useEffect(() => {
    if (firstSavingsRender.current) {
      firstSavingsRender.current = false;
      return;
    }
    explainAbortRef.current?.abort();
    revokeAudio();
    if (explainStateRef.current === "ready") {
      setSpeechToken(null);
      setSavingsChanged(true);
      return;
    }
    setExplainState("idle");
    setText("");
    setSource(null);
    setSpeechToken(null);
    setExplainErrorKey("explainError");
    setIsFallback(false);
    setSavingsChanged(false);
    setExtraToolsOpen(false);
  }, [savingsKey]);

  useEffect(() => {
    if (audioUrl && pendingPlayRef.current) {
      pendingPlayRef.current = false;
      const element = audioRef.current;
      if (element) {
        element.play().catch(() => {
          // Browser may wait for another tap; native controls stay visible.
        });
      }
    }
  }, [audioUrl]);

  async function handleExplain() {
    explainAbortRef.current?.abort();
    revokeAudio();
    const controller = new AbortController();
    explainAbortRef.current = controller;
    setExplainState("loading");
    setExplainErrorKey("explainError");
    setIsFallback(false);
    setSavingsChanged(false);
    setExtraToolsOpen(false);
    setText("");
    try {
      const response = await requestExplain(
        { oldBill, newBill, savings: savings ?? undefined, language, utility },
        controller.signal,
      );
      if (controller.signal.aborted) return;
      setText(response.text);
      setSource(response.source);
      setSpeechToken(response.speechToken);
      setExplainState("ready");
    } catch (error) {
      if (controller.signal.aborted) return;
      const requestError = error instanceof RequestError ? error : toRequestError(error);
      if (requestError.message === "aborted") return;
      const isExactSavedSample =
        isSample &&
        billsMatchSavedSample(oldBill, newBill) &&
        savingsMatchSavedSample(savings);
      const canFallback =
        isExactSavedSample &&
        (requestError.code === "limit_reached" ||
          requestError.code === "provider_error" ||
          requestError.code === "unreadable");
      if (canFallback) {
        setText(t("savedSampleExplanation"));
        setSource("saved");
        setSpeechToken(null);
        setIsFallback(true);
        setExplainState("ready");
        return;
      }
      setExplainErrorKey(
        requestError.code === "limit_reached"
          ? "explainLimit"
          : requestError.code === "provider_error"
            ? "explainProvider"
            : "explainError",
      );
      setExplainState("error");
    }
  }

  async function handleListen() {
    if (!speechToken || explainState !== "ready") return;
    speechAbortRef.current?.abort();
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    const controller = new AbortController();
    speechAbortRef.current = controller;
    setAudioState("loading");
    setAudioErrorKey(null);
    setAudioUrl(null);
    try {
      const blob = await requestSpeech({ text, language, speechToken }, controller.signal);
      if (controller.signal.aborted) return;
      const url = URL.createObjectURL(blob);
      audioUrlRef.current = url;
      pendingPlayRef.current = true;
      setAudioUrl(url);
      setAudioState("ready");
    } catch (error) {
      if (controller.signal.aborted) return;
      const requestError = error instanceof RequestError ? error : toRequestError(error);
      if (requestError.message === "aborted") return;
      setAudioErrorKey(requestError.code === "limit_reached" ? "listenLimit" : "listenError");
      setAudioState("error");
    }
  }

  return (
    <Card>
      <div data-testid="listen-panel">
      <h2 className="display-title text-[1.55rem] font-bold leading-tight">{t("explainTitle")}</h2>
      <p className="mt-1.5 text-sm leading-relaxed text-[color:var(--muted)]">{t("explainSubtitle")}</p>

      <div className="mt-4 space-y-3">
        {explainState === "idle" ? (
          <Button variant="accent" block className="!min-h-[3.25rem] text-base" onClick={handleExplain}>
            {t("explainButton")}
          </Button>
        ) : null}

        {explainState === "loading" ? (
          <div className="rounded-[12px] border border-dashed border-[color:var(--line-strong)] bg-[color:var(--sheet-soft)] p-4 text-[color:var(--muted)]">
            <Spinner label={t("explainLoading")} />
          </div>
        ) : null}

        {explainState === "error" ? (
          <Alert tone="error">
            <p>{t(explainErrorKey)}</p>
            <div className="mt-3">
              <Button small variant="secondary" onClick={handleExplain}>
                {t("explainRetry")}
              </Button>
            </div>
          </Alert>
        ) : null}

        {explainState === "ready" ? (
          <div className="space-y-3">
            {isFallback ? (
              <Alert tone="warning">
                <p className="font-bold">{t("explainFallbackLabel")}</p>
                <p className="mt-1 text-xs">{t("explainSavedNote")}</p>
                <div className="mt-3">
                  <Button small variant="secondary" onClick={handleExplain}>
                    {t("explainRetry")}
                  </Button>
                </div>
              </Alert>
            ) : (
              <span className="badge badge-review">
                {source === "model" ? t("sourceModel") : t("sourceTemplate")}
              </span>
            )}
            <div className="explanation-slip" lang={language}>
              <p className="whitespace-pre-line">{text}</p>
            </div>
            {savingsChanged ? (
              <Alert tone="warning">
                <p>{t("explainSavingsChanged")}</p>
                <div className="mt-3">
                  <Button small variant="secondary" onClick={handleExplain}>
                    {t("explainRetry")}
                  </Button>
                </div>
              </Alert>
            ) : null}

            {speechToken ? (
              <div className="space-y-2 pt-0.5">
                <Button
                  variant="primary"
                  block
                  className="!min-h-[3rem]"
                  onClick={handleListen}
                  disabled={audioState === "loading"}
                >
                  {audioState === "loading"
                    ? t("listenLoading")
                    : audioState === "error"
                      ? t("listenRetry")
                      : t("listenButton")}
                </Button>
                <p className="text-center text-xs leading-relaxed text-[color:var(--muted)]">{t("listenHint")}</p>
              </div>
            ) : null}

            {audioState === "loading" ? (
              <div className="text-sm text-[color:var(--muted)]">
                <Spinner label={t("listenLoading")} />
              </div>
            ) : null}

            {audioErrorKey ? <Alert tone="error">{t(audioErrorKey)}</Alert> : null}

            {audioUrl ? (
              <div className="space-y-1.5 rounded-[12px] border border-[color:var(--line)] bg-[color:var(--sheet-soft)] p-2.5">
                <audio
                  ref={audioRef}
                  controls
                  src={audioUrl}
                  aria-label={t("audioLabel")}
                  className="audio-player"
                  onPlay={() => setIsPlaying(true)}
                  onPause={() => setIsPlaying(false)}
                  onEnded={() => setIsPlaying(false)}
                  onError={() => {
                    setAudioState("error");
                    setAudioErrorKey("listenError");
                  }}
                />
                {isPlaying ? (
                  <p className="px-1 text-xs text-[color:var(--muted)]" role="status">
                    {t("listenPlaying")}
                  </p>
                ) : null}
              </div>
            ) : null}
            {extraToolsOpen ? (
              <ExtraTools
                t={t}
                language={language}
                utility={utility}
                oldBill={oldBill}
                newBill={newBill}
                savings={savings}
                text={text}
                speechToken={speechToken}
              />
            ) : (
              <Button
                small
                variant="secondary"
                onClick={() => setExtraToolsOpen(true)}
              >
                {t("extraToolsOpen")}
              </Button>
            )}
          </div>
        ) : null}
      </div>
      </div>
    </Card>
  );
}
