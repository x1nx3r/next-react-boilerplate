"use client";

import { useTranslations } from "next-intl";

export function TableEmptyLabel() {
  const t = useTranslations("table");
  return <>{t("empty")}</>;
}
