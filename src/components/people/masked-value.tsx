"use client";
import { useTranslations } from "next-intl";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { MASKED_PLACEHOLDER } from "@/lib/people/ui-helpers";

export function MaskedValue() {
  const t = useTranslations("people");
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
