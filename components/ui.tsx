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

export function Card({
  children,
  className,
  hidden = false,
}: {
  children: ReactNode;
  className?: string;
  hidden?: boolean;
}) {
  return (
    <section className={cn("card p-4 sm:p-5", className)} hidden={hidden}>
      {children}
    </section>
  );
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
        "alert",
        tone === "error" && "alert-error",
        tone === "warning" && "alert-warning",
        tone === "info" && "alert-info",
        tone === "success" && "alert-success",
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
