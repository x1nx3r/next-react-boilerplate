import { getTranslations } from "next-intl/server";

/**
 * Renders a masked value (`••••`) with an accessible tooltip explaining that
 * the actor lacks the field permission from docs/hris/02-identity-rbac.md §5.
 */
export async function HiringMaskedValue() {
  const t = await getTranslations("hiring.common");
  return (
    <span
      className="cursor-help font-mono text-muted-foreground"
      title={t("maskedTooltip")}
      aria-label={t("maskedTooltip")}
    >
      ••••
    </span>
  );
}
