"use client";
import { useTranslations } from "next-intl";
import { PageHeader } from "@/components/common/page-header";
import { Button } from "@/components/ui/button";

export default function AttendanceExceptionsError({
  reset,
}: {
  reset: () => void;
}) {
  const t = useTranslations("errorPages.server");
  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={t("title")}
        description={t("description")}
        actions={
          <Button type="button" onClick={() => reset()}>
            {t("retry")}
          </Button>
        }
      />
    </div>
  );
}
