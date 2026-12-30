"use client";

import type { ReactNode } from "react";
import { CheckIcon } from "@x1nx3r/altics-react-icons";
import { useTranslations } from "next-intl";
import { cn } from "cn";

export type FormWizardStep = {
  value: string;
  label: ReactNode;
  description?: ReactNode;
  error?: boolean | number;
};

/**
 * Controlled step header for wizard-style forms. The parent owns validation
 * and which step is currently rendered so steps can preserve form state.
 */
export function FormWizard({
  steps,
  value,
  onValueChange,
  children,
  className,
}: {
  steps: readonly FormWizardStep[];
  value: string;
  onValueChange: (value: string) => void;
  children: ReactNode;
  className?: string;
}) {
  const t = useTranslations("common");
  const activeIndex = Math.max(
    0,
    steps.findIndex((step) => step.value === value),
  );
  const activeStep = steps[activeIndex];
  return (
    <div className={cn("flex flex-col gap-5", className)}>
      <div className="flex flex-col gap-3">
        <ol
          className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center"
          aria-label={t("formSteps")}
        >
          {steps.map((step, index) => {
            const active = step.value === value;
            const complete = index < activeIndex;
            const count =
              typeof step.error === "number" ? step.error : step.error ? 1 : 0;
            return (
              <li key={step.value} className="flex min-w-0 items-center gap-2">
                <button
                  type="button"
                  onClick={() => onValueChange(step.value)}
                  aria-current={active ? "step" : undefined}
                  disabled={!active && !complete && index > activeIndex}
                  className={cn(
                    "flex min-w-0 items-center gap-2 rounded-full border px-3 py-1.5 text-left text-sm transition-colors",
                    active
                      ? "border-primary bg-primary/10 font-medium text-foreground"
                      : complete
                        ? "border-border bg-background text-foreground hover:border-primary/40"
                        : "border-border/70 bg-muted/30 text-muted-foreground",
                  )}
                >
                  <span
                    className={cn(
                      "flex size-5 shrink-0 items-center justify-center rounded-full text-xs font-semibold",
                      active || complete
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground",
                    )}
                  >
                    {complete ? (
                      <CheckIcon className="size-3" aria-hidden="true" />
                    ) : (
                      index + 1
                    )}
                  </span>
                  <span className="truncate">{step.label}</span>
                  {count > 0 ? (
                    <span
                      aria-label={t("formErrors", { count })}
                      className="inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-destructive/10 text-[11px] font-semibold text-destructive"
                    >
                      {count}
                    </span>
                  ) : null}
                </button>
                {index < steps.length - 1 ? (
                  <span
                    aria-hidden="true"
                    className="hidden h-px w-6 bg-border sm:block"
                  />
                ) : null}
              </li>
            );
          })}
        </ol>
        <p className="text-xs text-muted-foreground">
          {t("stepProgress", {
            current: activeIndex + 1,
            total: steps.length,
          })}
          {activeStep?.description ? ` · ${activeStep.description}` : ""}
        </p>
      </div>
      {children}
    </div>
  );
}
