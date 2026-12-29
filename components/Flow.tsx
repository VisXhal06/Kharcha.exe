"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { BillFields, CompareResult, Language, Utility } from "@/lib/contracts";
import { makeT, type MessageKey } from "@/lib/i18n";
import { SAMPLE_NEW, SAMPLE_OLD } from "@/lib/client/sample";
import { LanguageStep } from "./LanguageStep";
import { HomeStep } from "./HomeStep";
import { UploadStep, type EvidenceMap, type ReadyBill } from "./UploadStep";
import { ConfirmStep } from "./ConfirmStep";
import { ResultStep } from "./ResultStep";
import { Button } from "./ui";

type Step = "language" | "home" | "upload" | "confirm" | "result";
// Uploaded files live in React state only.
type BillFiles = { oldFile?: File; newFile?: File };

const STEP_ORDER: Step[] = ["home", "upload", "confirm", "result"];
const STEP_LABEL_KEYS: Record<Exclude<Step, "language">, MessageKey> = {
  home: "stepStart",
  upload: "stepUpload",
  confirm: "stepConfirm",
  result: "stepResult",
};

function CurrentStep({
  step,
  language,
  utility,
  t,
  isSample,
  oldBill,
  newBill,
  oldEvidence,
  newEvidence,
  files,
  result,
  onTrySample,
  onAddBills,
  onGasBills,
  onGasUpload,
  onUploadContinue,
  onTypeInstead,
  onCompare,
  onEdit,
  onStartOver,
}: {
  step: Exclude<Step, "language">;
  language: Language;
  utility: Utility;
  t: ReturnType<typeof makeT>;
  isSample: boolean;
  oldBill: BillFields | null;
  newBill: BillFields | null;
  oldEvidence: EvidenceMap;
  newEvidence: EvidenceMap;
  files: BillFiles;
  result: Extract<CompareResult, { ok: true }> | null;
  onTrySample: () => void;
  onAddBills: () => void;
  onGasBills: () => void;
  onGasUpload: () => void;
  onUploadContinue: (oldBill: ReadyBill, newBill: ReadyBill) => void;
  onTypeInstead: (oldBill: ReadyBill | null, newBill: ReadyBill | null) => void;
  onCompare: (oldBill: BillFields, newBill: BillFields, result: Extract<CompareResult, { ok: true }>, swapped: boolean) => void;
  onEdit: () => void;
  onStartOver: () => void;
}) {
  if (step === "home") {
    return <HomeStep t={t} onTrySample={onTrySample} onAddBills={onAddBills} onGasBills={onGasBills} onGasUpload={onGasUpload} />;
  }
  if (step === "upload") {
    return <UploadStep t={t} utility={utility} onContinue={onUploadContinue} onTypeInstead={onTypeInstead} onTrySample={onTrySample} />;
  }
  if (step === "confirm") {
    return (
      <ConfirmStep
        t={t}
        isSample={isSample}
        oldBill={oldBill}
        newBill={newBill}
        oldEvidence={oldEvidence}
        newEvidence={newEvidence}
        oldFile={files.oldFile}
        newFile={files.newFile}
        onCompare={onCompare}
      />
    );
  }
  if (oldBill && newBill && result) {
    return (
      <ResultStep
        t={t}
        language={language}
        utility={utility}
        isSample={isSample}
        oldBill={oldBill}
        newBill={newBill}
        result={result}
        onEdit={onEdit}
        onStartOver={onStartOver}
      />
    );
  }
  return <HomeStep t={t} onTrySample={onTrySample} onAddBills={onAddBills} onGasBills={onGasBills} onGasUpload={onGasUpload} />;
}

export function Flow() {
  const [language, setLanguage] = useState<Language | null>(null);
  const [step, setStep] = useState<Step>("language");
  const previousStepRef = useRef<Exclude<Step, "language">>("home");
  const [utility, setUtility] = useState<Utility>("electricity");
  const [isSample, setIsSample] = useState(false);
  const [oldBill, setOldBill] = useState<BillFields | null>(null);
  const [newBill, setNewBill] = useState<BillFields | null>(null);
  const [oldEvidence, setOldEvidence] = useState<EvidenceMap>({});
  const [newEvidence, setNewEvidence] = useState<EvidenceMap>({});
  const [files, setFiles] = useState<BillFiles>({});
  const [result, setResult] = useState<Extract<CompareResult, { ok: true }> | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);
  const firstRenderRef = useRef(true);

  const t = language ? makeT(language, utility) : null;

  useEffect(() => {
    if (!language) return;
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    if (firstRenderRef.current) {
      firstRenderRef.current = false;
      return;
    }
    window.scrollTo({ top: 0, behavior: "auto" });
    mainRef.current?.focus({ preventScroll: true });
  }, [step]);

  const handleSelectLanguage = (next: Language) => {
    setLanguage(next);
    setStep(previousStepRef.current);
  };

  const openLanguagePicker = () => {
    if (step !== "language") previousStepRef.current = step;
    setStep("language");
  };

  const handleTrySample = useCallback(() => {
    setUtility("electricity");
    setIsSample(true);
    setOldBill(SAMPLE_OLD);
    setNewBill(SAMPLE_NEW);
    setOldEvidence({});
    setNewEvidence({});
    setFiles({});
    setResult(null);
    setStep("confirm");
  }, []);

  const handleAddBills = useCallback(() => {
    setUtility("electricity");
    setIsSample(false);
    setOldBill(null);
    setNewBill(null);
    setOldEvidence({});
    setNewEvidence({});
    setFiles({});
    setResult(null);
    setStep("upload");
  }, []);

  const handleGasBills = useCallback(() => {
    setUtility("gas");
    setIsSample(false);
    setOldBill(null);
    setNewBill(null);
    setOldEvidence({});
    setNewEvidence({});
    setFiles({});
    setResult(null);
    setStep("confirm");
  }, []);

  const handleGasUpload = useCallback(() => {
    setUtility("gas");
    setIsSample(false);
    setOldBill(null);
    setNewBill(null);
    setOldEvidence({});
    setNewEvidence({});
    setFiles({});
    setResult(null);
    setStep("upload");
  }, []);

  const handleUploadContinue = useCallback((oldData: ReadyBill, newData: ReadyBill) => {
    setIsSample(false);
    setOldBill(oldData.fields);
    setNewBill(newData.fields);
    setOldEvidence(oldData.evidence);
    setNewEvidence(newData.evidence);
    setFiles({ oldFile: oldData.file, newFile: newData.file });
    setResult(null);
    setStep("confirm");
  }, []);

  const handleTypeInstead = useCallback((oldData: ReadyBill | null, newData: ReadyBill | null) => {
    setIsSample(false);
    setOldBill(oldData?.fields ?? null);
    setNewBill(newData?.fields ?? null);
    setOldEvidence(oldData?.evidence ?? {});
    setNewEvidence(newData?.evidence ?? {});
    setFiles({});
    setResult(null);
    setStep("confirm");
  }, []);

  const handleCompare = useCallback(
    (nextOld: BillFields, nextNew: BillFields, nextResult: Extract<CompareResult, { ok: true }>, swapped: boolean) => {
      setOldBill(nextOld);
      setNewBill(nextNew);
      if (swapped) {
        setFiles((previous) => ({ oldFile: previous.newFile, newFile: previous.oldFile }));
        setOldEvidence(newEvidence);
        setNewEvidence(oldEvidence);
      }
      setResult(nextResult);
      setStep("result");
    },
    [oldEvidence, newEvidence],
  );

  const handleEdit = useCallback(() => setStep("confirm"), []);

  const handleStartOver = useCallback(() => {
    setIsSample(false);
    setOldBill(null);
    setNewBill(null);
    setOldEvidence({});
    setNewEvidence({});
    setFiles({});
    setResult(null);
    setUtility("electricity");
    setStep("home");
  }, []);

  const handleBack = () => {
    if (step === "upload") handleStartOver();
    else if (step === "confirm" && utility === "gas") handleStartOver();
    else if (step === "confirm") {
      setFiles({});
      setStep(isSample ? "home" : "upload");
    }
    else if (step === "result") setStep("confirm");
    else if (step === "language" && language) setStep(previousStepRef.current);
  };

  if (!language || !t || step === "language") {
    return <LanguageStep t={t ?? makeT("en-IN")} onSelect={handleSelectLanguage} />;
  }

  const orderIndex = STEP_ORDER.indexOf(step);
  const showBack = step !== "home";

  return (
    <div className="app-shell pt-3 sm:pt-5">
      <header className="masthead">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="brand-mark">
              <span className="brand-dot" aria-hidden="true" />
              {t("appName")}
            </p>
            <p className="mt-1.5 text-sm font-semibold leading-snug text-[color:var(--ink)]">{t("tagline")}</p>
          </div>
          <Button variant="ghost" small onClick={openLanguagePicker} className="shrink-0">
            {t("changeLanguage")}
          </Button>
        </div>
      </header>

      <nav aria-label={t("stepAria")} className="step-rail">
        <ol className="grid grid-cols-4 gap-1.5">
          {STEP_ORDER.map((item, index) => {
            const active = item === step;
            const done = index < orderIndex;
            return (
              <li key={item} className="min-w-0" aria-current={active ? "step" : undefined}>
                <div className={`step-chip ${active ? "step-chip-active" : done ? "step-chip-done" : ""}`}>
                  <span className="step-index" aria-hidden="true">
                    {done ? "✓" : index + 1}
                  </span>
                  <span className="min-w-0 whitespace-normal leading-tight">{t(STEP_LABEL_KEYS[item as Exclude<Step, "language">])}</span>
                </div>
              </li>
            );
          })}
        </ol>
        <p className="sr-only">{t("stepOf", { current: orderIndex + 1, total: STEP_ORDER.length })}</p>
      </nav>

      {showBack ? (
        <div className="mb-2.5">
          <Button variant="ghost" small onClick={handleBack} className="-ml-2">
            <span aria-hidden="true">←</span> {t("back")}
          </Button>
        </div>
      ) : null}

      <main ref={mainRef} tabIndex={-1} className="outline-none">
        <CurrentStep
          step={step}
          language={language}
          utility={utility}
          t={t}
          isSample={isSample}
          oldBill={oldBill}
          newBill={newBill}
          oldEvidence={oldEvidence}
          newEvidence={newEvidence}
          files={files}
          result={result}
          onTrySample={handleTrySample}
          onAddBills={handleAddBills}
          onGasBills={handleGasBills}
          onGasUpload={handleGasUpload}
          onUploadContinue={handleUploadContinue}
          onTypeInstead={handleTypeInstead}
          onCompare={handleCompare}
          onEdit={handleEdit}
          onStartOver={handleStartOver}
        />
      </main>

      <footer className="footer-note">
        <p>{t("footerNote")}</p>
        {language !== "en-IN" ? (
          <p className="font-semibold text-[color:var(--ink)]">{t("translationReview")}</p>
        ) : null}
      </footer>
    </div>
  );
}
