"use client";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";

export function PrintPayslipButton() {
  const t = useTranslations("payroll.payslips.print");
  return (
    <Button type="button" onClick={() => window.print()}>
      {t("printButton")}
    </Button>
  );
}
