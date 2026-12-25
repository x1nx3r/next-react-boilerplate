"use client";
import { useTranslations } from "next-intl";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
const MASKED_PLACEHOLDER = "••••";
/**
 * Renders a masked report field (`••••`) with an accessible tooltip explaining
 * that the actor lacks the column/field permission from docs/hris/02 §5.
 */
export function ReportingMaskedValue({ tooltip }: { tooltip?: string }) {
  const t = useTranslations("reports");
  const label = tooltip ?? t("common.maskedTooltip");
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          tabIndex={0}
          aria-label={label}
          title={label}
          className="cursor-help font-mono tracking-wider text-muted-foreground"
        >
          {MASKED_PLACEHOLDER}
        </span>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
