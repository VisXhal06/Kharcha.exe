"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

type Variant = "primary" | "accent" | "secondary" | "ghost";

export function Button({
  variant = "secondary",
  small = false,
  block = false,
  className,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; small?: boolean; block?: boolean }) {
  return (
    <button
      type={type}
      className={cn(
        "btn",
        variant === "primary" && "btn-primary",
        variant === "accent" && "btn-accent",
        variant === "secondary" && "btn-secondary",
        variant === "ghost" && "btn-ghost",
        small && "btn-sm",
        block && "btn-block",
        className,
      )}
      {...props}
    />
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <section className={cn("card p-4 sm:p-5", className)}>{children}</section>;
}

export function SampleBadge({ label }: { label: string }) {
  return <span className="badge badge-sample">{label}</span>;
}

export function Alert({
  children,
  tone = "error",
  className,
}: {
  children: ReactNode;
  tone?: "error" | "warning" | "info" | "success";
  className?: string;
}) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "rounded-xl border px-3 py-2.5 text-sm",
        tone === "error" && "border-red-300 bg-red-50 text-red-900",
        tone === "warning" && "border-amber-300 bg-amber-50 text-amber-950",
        tone === "info" && "border-teal-200 bg-teal-50 text-teal-950",
        tone === "success" && "border-emerald-300 bg-emerald-50 text-emerald-950",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-2" role="status" aria-live="polite">
      <span
        aria-hidden="true"
        className="inline-block h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-current border-r-transparent"
      />
      {label ? <span>{label}</span> : null}
    </span>
  );
}
