"use client";

import { useEffect, useRef, useState } from "react";
import type { AskIntent, AskResponse, BillFields, Language, SavingsInput, Utility } from "@/lib/contracts";
import type { MessageKey, TFunction } from "@/lib/i18n";
import { requestAsk, requestSpeech } from "@/lib/client/api";
import { RequestError, toRequestError } from "@/lib/client/errors";
import { Alert, Button, Card, Spinner } from "./ui";

const MAX_RECORD_MS = 20_000;
const MIME_CANDIDATES = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];

const INTENTS: { intent: AskIntent; label: MessageKey }[] = [
  { intent: "why_change", label: "askWhy" },
  { intent: "biggest_cause", label: "askBiggest" },
  { intent: "how_to_save", label: "askSave" },
  { intent: "other", label: "askOther" },
];

type RecorderState = "idle" | "starting" | "recording" | "error";
type AnswerState = "idle" | "loading" | "ready" | "error";
type AudioState = "idle" | "loading" | "ready" | "error";

function nowMs(): number {
  return Date.now();
}

function pickMimeType(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  return MIME_CANDIDATES.find((type) => {
    try {
      return MediaRecorder.isTypeSupported(type);
    } catch {
      return false;
    }
  });
}

function extensionFor(type: string): string {
  if (type.includes("mp4")) return "m4a";
  if (type.includes("ogg")) return "ogg";
  if (type.includes("wav")) return "wav";
  return "webm";
}

function micErrorKey(error: unknown): MessageKey {
  if (error instanceof DOMException) {
    if (error.name === "NotAllowedError" || error.name === "SecurityError") return "voiceMicDenied";
    if (error.name === "NotFoundError" || error.name === "DevicesNotFoundError") return "voiceNoMic";
  }
  return "voiceRecordingFailed";
}

export function VoiceQuestion({
  t,
  language,
  utility,
  oldBill,
  newBill,
  savings,
}: {
  t: TFunction;
  language: Language;
  utility: Utility;
  oldBill: BillFields;
  newBill: BillFields;
  savings: SavingsInput | null;
}) {
  const [recorderState, setRecorderState] = useState<RecorderState>("idle");
  const [recorderErrorKey, setRecorderErrorKey] = useState<MessageKey | null>(null);
  const [recordedMs, setRecordedMs] = useState(0);
  const [answerState, setAnswerState] = useState<AnswerState>("idle");
  const [answer, setAnswer] = useState<AskResponse | null>(null);
  const [errorKey, setErrorKey] = useState<MessageKey | null>(null);
  const [audioState, setAudioState] = useState<AudioState>("idle");
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioErrorKey, setAudioErrorKey] = useState<MessageKey | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  const mountedRef = useRef(true);
  const requestIdRef = useRef(0);
  const recordingIdRef = useRef(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordStartRef = useRef(0);
  const stopTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const askAbortRef = useRef<AbortController | null>(null);
  const speechAbortRef = useRef<AbortController | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);
  const pendingPlayRef = useRef(false);
  const lastContextKeyRef = useRef<string | null>(null);
  const contextKey = JSON.stringify({ oldBill, newBill, savings, language, utility });

  function clearRecordTimers() {
    if (stopTimerRef.current !== null) {
      clearTimeout(stopTimerRef.current);
      stopTimerRef.current = null;
    }
    if (tickRef.current !== null) {
      clearInterval(tickRef.current);
      tickRef.current = null;
    }
  }

  function releaseStream() {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  }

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

  function cancelRecording() {
    requestIdRef.current += 1;
    recordingIdRef.current += 1;
    clearRecordTimers();
    const recorder = recorderRef.current;
    recorderRef.current = null;
    if (recorder && recorder.state !== "inactive") {
      try {
        recorder.stop();
      } catch {
        // The microphone stream is released below either way.
      }
    }
    releaseStream();
    setRecordedMs(0);
    setRecorderState("idle");
  }

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      requestIdRef.current += 1;
      recordingIdRef.current += 1;
      askAbortRef.current?.abort();
      speechAbortRef.current?.abort();
      if (audioUrlRef.current) URL.revokeObjectURL(audioUrlRef.current);
      clearRecordTimers();
      const recorder = recorderRef.current;
      recorderRef.current = null;
      if (recorder && recorder.state !== "inactive") {
        try {
          recorder.stop();
        } catch {
          // Ignore recorder shutdown errors on unmount.
        }
      }
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (lastContextKeyRef.current === contextKey) return;
    lastContextKeyRef.current = contextKey;
    requestIdRef.current += 1;
    recordingIdRef.current += 1;
    askAbortRef.current?.abort();
    speechAbortRef.current?.abort();
    clearRecordTimers();
    const recorder = recorderRef.current;
    recorderRef.current = null;
    if (recorder && recorder.state !== "inactive") {
      try {
        recorder.stop();
      } catch {
        // Ignore recorder shutdown errors when the inputs change.
      }
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    pendingPlayRef.current = false;
    setRecorderState("idle");
    setRecorderErrorKey(null);
    setRecordedMs(0);
    setAnswerState("idle");
    setAnswer(null);
    setErrorKey(null);
    setAudioUrl(null);
    setAudioState("idle");
    setAudioErrorKey(null);
    setIsPlaying(false);
  }, [contextKey]);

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

  async function runAsk(request: { intent: AskIntent } | { audio: Blob; audioName: string; durationMs: number }) {
    askAbortRef.current?.abort();
    revokeAudio();
    const controller = new AbortController();
    askAbortRef.current = controller;
    setAnswerState("loading");
    setErrorKey(null);
    try {
      const response = await requestAsk(
        {
          context: { oldBill, newBill, savings: savings ?? undefined, language, utility },
          ...request,
        },
        controller.signal,
      );
      if (controller.signal.aborted) return;
      setAnswer(response);
      setAnswerState("ready");
    } catch (error) {
      if (controller.signal.aborted) return;
      const requestError = error instanceof RequestError ? error : toRequestError(error);
      if (requestError.message === "aborted") return;
      setAnswer(null);
      setErrorKey(
        requestError.code === "limit_reached"
          ? "askLimit"
          : requestError.code === "provider_error"
            ? "askProvider"
            : "askError",
      );
      setAnswerState("error");
    }
  }

  async function startRecording() {
    if (recorderState === "starting" || recorderState === "recording") return;
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setRecorderErrorKey("voiceUnsupported");
      setRecorderState("error");
      return;
    }
    askAbortRef.current?.abort();
    revokeAudio();
    setAnswer(null);
    setAnswerState("idle");
    setErrorKey(null);
    setRecorderErrorKey(null);
    const startId = ++requestIdRef.current;
    setRecorderState("starting");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mountedRef.current || requestIdRef.current !== startId) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const mimeType = pickMimeType();
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      const recordingId = ++recordingIdRef.current;
      streamRef.current = stream;
      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        if (recordingIdRef.current !== recordingId) return;
        clearRecordTimers();
        releaseStream();
        recorderRef.current = null;
        const elapsed = Math.min(MAX_RECORD_MS, Math.max(1, Math.round(nowMs() - recordStartRef.current)));
        setRecordedMs(0);
        setRecorderState("idle");
        const type = recorder.mimeType || chunksRef.current[0]?.type || "audio/webm";
        const blob = new Blob(chunksRef.current, { type });
        chunksRef.current = [];
        if (!blob.size) {
          setAnswer(null);
          setErrorKey("voiceNoAudio");
          setAnswerState("error");
          return;
        }
        void runAsk({
          audio: blob,
          audioName: `question.${extensionFor(type)}`,
          durationMs: elapsed,
        });
      };
      recorder.onerror = () => {
        if (recordingIdRef.current !== recordingId) return;
        recordingIdRef.current += 1;
        clearRecordTimers();
        releaseStream();
        recorderRef.current = null;
        setRecordedMs(0);
        setRecorderErrorKey("voiceRecordingFailed");
        setRecorderState("error");
      };
      recorderRef.current = recorder;
      recordStartRef.current = nowMs();
      recorder.start(1000);
      setRecordedMs(0);
      setRecorderState("recording");
      stopTimerRef.current = setTimeout(() => {
        const active = recorderRef.current;
        if (!active) return;
        clearRecordTimers();
        if (active.state !== "inactive") {
          try {
            active.stop();
          } catch {
            recordingIdRef.current += 1;
            releaseStream();
            recorderRef.current = null;
            setRecorderState("error");
            setRecorderErrorKey("voiceRecordingFailed");
          }
        }
      }, MAX_RECORD_MS);
      tickRef.current = setInterval(() => {
        setRecordedMs(Math.min(MAX_RECORD_MS, nowMs() - recordStartRef.current));
      }, 200);
    } catch (error) {
      if (!mountedRef.current || requestIdRef.current !== startId) return;
      recordingIdRef.current += 1;
      recorderRef.current = null;
      chunksRef.current = [];
      releaseStream();
      setRecorderErrorKey(micErrorKey(error));
      setRecorderState("error");
    }
  }

  function stopRecording() {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === "inactive") return;
    clearRecordTimers();
    try {
      recorder.stop();
    } catch {
      recordingIdRef.current += 1;
      releaseStream();
      recorderRef.current = null;
      setRecorderState("error");
      setRecorderErrorKey("voiceRecordingFailed");
    }
  }

  function handleIntent(intent: AskIntent) {
    if (recorderState === "starting" || recorderState === "recording" || answerState === "loading") return;
    void runAsk({ intent });
  }

  async function handleListen() {
    if (!answer?.speechToken || answerState !== "ready") return;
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
      const blob = await requestSpeech(
        { text: answer.text, language, speechToken: answer.speechToken },
        controller.signal,
      );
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

  const busyRecording = recorderState === "starting" || recorderState === "recording";
  const seconds = Math.min(20, Math.max(1, Math.ceil(recordedMs / 1000)));

  return (
    <Card>
      <div data-testid="voice-question">
        <h2 className="display-title text-[1.55rem] font-bold leading-tight">{t("voiceTitle")}</h2>
        <p className="mt-1.5 text-sm leading-relaxed text-[color:var(--muted,#57534e)]">{t("voiceSubtitle")}</p>

        <div className="mt-4 space-y-3">
          {recorderState === "idle" || recorderState === "error" ? (
            <Button
              variant="secondary"
              block
              className="!min-h-[3rem]"
              onClick={() => void startRecording()}
              disabled={answerState === "loading"}
            >
              <span aria-hidden="true">●</span> {t("voiceRecord")}
            </Button>
          ) : null}

          {recorderState === "starting" ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-dashed border-[color:var(--line-strong,#c6b79c)] bg-[color:var(--sheet-soft,#faf4e8)] p-3 text-sm text-[color:var(--muted,#57534e)]">
              <Spinner label={t("voiceRequestingMic")} />
              <Button variant="ghost" small onClick={cancelRecording}>
                {t("voiceCancel")}
              </Button>
            </div>
          ) : null}

          {recorderState === "recording" ? (
            <div className="space-y-2 rounded-[12px] border border-[color:var(--accent-line,#efc0a2)] bg-[color:var(--accent-soft,#fff1e7)] p-3">
              <p role="status" aria-live="polite" className="text-sm font-semibold">
                {t("voiceRecording", { seconds })}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button variant="accent" small onClick={stopRecording}>
                  {t("voiceStop")}
                </Button>
                <Button variant="ghost" small onClick={cancelRecording}>
                  {t("voiceCancel")}
                </Button>
              </div>
            </div>
          ) : null}

          {recorderState === "error" && recorderErrorKey ? (
            <Alert tone="warning">{t(recorderErrorKey)}</Alert>
          ) : null}

          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-[color:var(--muted,#57534e)]">
              {t("voiceTapPrompt")}
            </p>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {INTENTS.map((item) => (
                <Button
                  key={item.intent}
                  variant="secondary"
                  block
                  className="!min-h-[2.75rem] justify-start text-left"
                  onClick={() => handleIntent(item.intent)}
                  disabled={busyRecording || answerState === "loading"}
                >
                  {t(item.label)}
                </Button>
              ))}
            </div>
          </div>

          <p className="text-xs leading-relaxed text-[color:var(--muted,#57534e)]">{t("voicePrivacyNote")}</p>

          {answerState === "loading" ? (
            <div className="rounded-[12px] border border-dashed border-[color:var(--line-strong,#c6b79c)] bg-[color:var(--sheet-soft,#faf4e8)] p-4 text-[color:var(--muted,#57534e)]">
              <Spinner label={t("askLoading")} />
            </div>
          ) : null}

          {answerState === "error" && errorKey ? <Alert tone="error">{t(errorKey)}</Alert> : null}

          {answerState === "ready" && answer ? (
            <div className="space-y-3">
              {answer.transcript ? (
                <div className="rounded-[12px] border border-[color:var(--line,#e1d6c2)] bg-[color:var(--sheet-soft,#faf4e8)] p-3">
                  <p className="text-xs font-semibold text-[color:var(--muted,#57534e)]">{t("askTranscript")}</p>
                  <p className="mt-1 text-sm leading-relaxed" lang={language}>
                    {answer.transcript}
                  </p>
                </div>
              ) : null}

              <span className="badge badge-review">
                {answer.source === "model" ? t("sourceModel") : t("sourceTemplate")}
              </span>
              <div
                lang={language}
                style={{
                  padding: "1rem",
                  border: "1px solid var(--line, #e1d6c2)",
                  borderLeft: "3px solid var(--accent-line, #efc0a2)",
                  borderRadius: "12px",
                  background: "#fffaf2",
                  fontSize: "1rem",
                  lineHeight: 1.7,
                }}
              >
                <p className="whitespace-pre-line">{answer.text}</p>
              </div>

              {answer.speechToken ? (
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
                        : t("voiceListen")}
                  </Button>
                  <p className="text-center text-xs leading-relaxed text-[color:var(--muted,#57534e)]">{t("voiceListenHint")}</p>
                </div>
              ) : null}

              {audioState === "loading" ? (
                <div className="text-sm text-[color:var(--muted,#57534e)]">
                  <Spinner label={t("listenLoading")} />
                </div>
              ) : null}

              {audioErrorKey ? <Alert tone="error">{t(audioErrorKey)}</Alert> : null}

              {audioUrl ? (
                <div className="space-y-1.5 rounded-[12px] border border-[color:var(--line,#e1d6c2)] bg-[color:var(--sheet-soft,#faf4e8)] p-2.5">
                  <audio
                    ref={audioRef}
                    controls
                    src={audioUrl}
                    aria-label={t("voiceAudioLabel")}
                    className="h-10 w-full accent-[#0e625a]"
                    onPlay={() => setIsPlaying(true)}
                    onPause={() => setIsPlaying(false)}
                    onEnded={() => setIsPlaying(false)}
                    onError={() => {
                      setAudioState("error");
                      setAudioErrorKey("listenError");
                    }}
                  />
                  {isPlaying ? (
                    <p className="px-1 text-xs text-[color:var(--muted,#57534e)]" role="status">
                      {t("listenPlaying")}
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </Card>
  );
}
