"use client";
import { useTranslations } from "next-intl";
import type { TranslateFn } from "./helpers";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

const MASKED_PLACEHOLDER = "••••";

export function PerformanceMaskedValue() {
  const t = useTranslations("performance") as unknown as TranslateFn;
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          tabIndex={0}
          className="cursor-help font-medium tracking-wider text-muted-foreground"
        >
          {MASKED_PLACEHOLDER}
        </span>
      </TooltipTrigger>
      <TooltipContent>{t("maskedHint")}</TooltipContent>
    </Tooltip>
  );
}
