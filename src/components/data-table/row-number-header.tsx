"use client";

import { useTranslations } from "next-intl";
import { TableHead } from "@/components/ui/table";

export function RowNumberHeader() {
  const t = useTranslations("table");
  return (
    <TableHead
      scope="col"
      className="w-12 min-w-12 px-2 text-right font-medium tabular-nums"
    >
      {t("rowNumber")}
    </TableHead>
  );
}
