"use client";

import { useEffect, useId, useRef, useState, type ChangeEvent } from "react";
import type { BillFields, Evidence } from "@/lib/contracts";
import type { TFunction } from "@/lib/i18n";
import type { MessageKey } from "@/lib/i18n";
import { uploadBill, waitForBill } from "@/lib/client/api";
import { prepareBillFile } from "@/lib/client/compress";
import { RequestError, toRequestError, type ApiErrorCode } from "@/lib/client/errors";
import { formatPaise, formatUnits } from "@/lib/client/format";
import { Alert, Button, Card, Spinner } from "./ui";

export type EvidenceMap = Partial<Record<keyof BillFields, Evidence>>;
export type ReadyBill = { fields: BillFields; evidence: EvidenceMap; fileName: string };

const UPLOAD_ERROR_KEYS: Record<ApiErrorCode, MessageKey> = {
  invalid_input: "uploadInvalid",
  file_too_large: "uploadFileTooLarge",
  unsupported_file: "uploadUnsupported",
  password_protected: "uploadPassword",
  unreadable: "uploadUnreadable",
  limit_reached: "uploadLimit",
  provider_error: "uploadProvider",
  not_found: "uploadNotFound",
};

type SlotStatus = "idle" | "preparing" | "uploading" | "reading" | "ready" | "error";

function UploadSlot({
  title,
  t,
  onReady,
  onClear,
  onTrySample,
}: {
  title: string;
  t: TFunction;
  onReady: (bill: ReadyBill) => void;
  onClear: () => void;
  onTrySample: () => void;
}) {
  const inputId = useId();
  const hintId = `${inputId}-hint`;
  const statusId = `${inputId}-status`;
  const [status, setStatus] = useState<SlotStatus>("idle");
  const [errorCode, setErrorCode] = useState<ApiErrorCode | null>(null);
  const [retryable, setRetryable] = useState(true);
  const [canRetry, setCanRetry] = useState(false);
  const [fileName, setFileName] = useState("");
  const [ready, setReady] = useState<ReadyBill | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const retryFileRef = useRef<File | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortRef.current?.abort();
    };
  }, []);

  async function start(file: File) {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    retryFileRef.current = file;
    setCanRetry(true);
    setFileName(file.name);
    setErrorCode(null);
    setReady(null);
    setStatus("preparing");
    onClear();
    try {
      const prepared = await prepareBillFile(file);
      if (controller.signal.aborted) return;
      setStatus("uploading");
      const job = await uploadBill(prepared, controller.signal);
      if (controller.signal.aborted) return;
      setStatus("reading");
      const result = await waitForBill(job.token, job.pollAfterMs, { signal: controller.signal });
      if (controller.signal.aborted) return;
      if (result.status === "failed") {
        throw new RequestError(result.error.code, result.error.retryable);
      }
      if (result.status !== "ready") throw new RequestError("provider_error", true);
      const data: ReadyBill = { fields: result.fields, evidence: result.evidence, fileName: file.name };
      if (!mountedRef.current) return;
      setReady(data);
      setStatus("ready");
      onReady(data);
    } catch (error) {
      if (controller.signal.aborted || !mountedRef.current) return;
      const requestError = error instanceof RequestError ? error : toRequestError(error);
      if (requestError.message === "aborted") return;
      setErrorCode(requestError.code);
      setRetryable(requestError.retryable);
      setStatus("error");
    }
  }

  function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (file) void start(file);
  }

  function reset() {
    abortRef.current?.abort();
    retryFileRef.current = null;
    setCanRetry(false);
    setStatus("idle");
    setErrorCode(null);
    setFileName("");
    setReady(null);
    onClear();
  }

  const busy = status === "preparing" || status === "uploading" || status === "reading";
  const busyLabel =
    status === "preparing" ? t("compressing") : status === "uploading" ? t("uploading") : t("reading");

  return (
    <Card className={status === "error" ? "!border-red-300" : undefined}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-bold">{title}</h2>
        {status === "ready" ? (
          <span className="badge" style={{ background: "var(--fall-soft)", color: "var(--fall)" }}>
            ✓
          </span>
        ) : null}
      </div>

      <p id={hintId} className="mt-1 text-xs text-[#57534e]">
        {t("dropHint")}
      </p>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <label className="file-button btn btn-secondary btn-sm" htmlFor={inputId}>
          <input
            id={inputId}
            type="file"
            className="sr-only-input"
            accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
            onChange={handleFile}
            aria-describedby={`${hintId} ${statusId}`}
            disabled={busy}
          />
          <span>{status === "idle" ? t("chooseFile") : t("replaceFile")}</span>
        </label>
        {status !== "idle" ? (
          <Button variant="ghost" small onClick={reset}>
            {t("removeFile")}
          </Button>
        ) : null}
      </div>

      <div id={statusId} className="mt-3 text-sm" aria-live="polite">
        {status === "preparing" || status === "uploading" || status === "reading" ? (
          <div className="flex items-center gap-2 text-[#57534e]">
            <Spinner label={busyLabel} />
            {fileName ? <span className="truncate text-xs">({fileName})</span> : null}
          </div>
        ) : null}

        {status === "ready" && ready ? (
          <div className="space-y-1">
            <p className="font-semibold text-[#047857]">{t("billReady")}</p>
            <p className="num text-xs text-[#57534e]">
              {ready.fields.units !== null ? `${formatUnits(ready.fields.units)} kWh` : ""}
              {ready.fields.units !== null && ready.fields.totalPaise !== null ? " · " : ""}
              {ready.fields.totalPaise !== null ? formatPaise(ready.fields.totalPaise) : ""}
            </p>
            <p className="truncate text-xs text-[#57534e]">{ready.fileName}</p>
          </div>
        ) : null}

        {status === "error" && errorCode ? (
          <Alert tone="error">
            <p className="font-bold">{errorCode === "limit_reached" ? t("limitReachedTitle") : t("billFailed")}</p>
            <p className="mt-1">{t(UPLOAD_ERROR_KEYS[errorCode])}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {retryable && canRetry ? (
                <Button small variant="secondary" onClick={() => retryFileRef.current && void start(retryFileRef.current)}>
                  {t("retry")}
                </Button>
              ) : null}
              {errorCode === "limit_reached" ? (
                <Button small variant="accent" onClick={onTrySample}>
                  {t("sampleCta")}
                </Button>
              ) : null}
            </div>
          </Alert>
        ) : null}
      </div>
    </Card>
  );
}

export function UploadStep({
  t,
  onContinue,
  onTypeInstead,
  onTrySample,
}: {
  t: TFunction;
  onContinue: (oldBill: ReadyBill, newBill: ReadyBill) => void;
  onTypeInstead: (oldBill: ReadyBill | null, newBill: ReadyBill | null) => void;
  onTrySample: () => void;
}) {
  const [oldBill, setOldBill] = useState<ReadyBill | null>(null);
  const [newBill, setNewBill] = useState<ReadyBill | null>(null);

  return (
    <div className="space-y-4">
      <header>
        <h1 className="display-title text-3xl font-bold leading-tight sm:text-4xl">{t("uploadTitle")}</h1>
        <p className="mt-2 text-base text-[#57534e]">{t("uploadSubtitle")}</p>
      </header>

      <Alert tone="info">{t("privacyNote")}</Alert>

      <UploadSlot
        title={t("oldBillLabel")}
        t={t}
        onReady={setOldBill}
        onClear={() => setOldBill(null)}
        onTrySample={onTrySample}
      />
      <UploadSlot
        title={t("newBillLabel")}
        t={t}
        onReady={setNewBill}
        onClear={() => setNewBill(null)}
        onTrySample={onTrySample}
      />

      <div className="card space-y-3 p-4 sm:p-5">
        <Button
          variant="primary"
          block
          disabled={!oldBill || !newBill}
          onClick={() => oldBill && newBill && onContinue(oldBill, newBill)}
        >
          {t("continueToConfirm")}
        </Button>
        {!oldBill || !newBill ? <p className="text-center text-xs text-[#57534e]">{t("bothBillsNeeded")}</p> : null}
        <Button variant="secondary" block onClick={() => onTypeInstead(oldBill, newBill)}>
          {t("typeInstead")}
        </Button>
        <p className="text-center text-xs text-[#57534e]">{t("typedEntryNote")}</p>
      </div>
    </div>
  );
}
