"use client";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

type Translate = (key: string) => string;

export function DownloadPayslipDocumentButton({
  documentId,
}: {
  documentId: string;
}) {
  const t = useTranslations("payroll.payslips.detail");
  const tAll = useTranslations();
  const [pending, setPending] = useState(false);
  async function download() {
    setPending(true);
    try {
      const response = await fetch(
        `/api/v1/documents/${encodeURIComponent(documentId)}/download-token`,
        {
          method: "POST",
          headers: { "Idempotency-Key": crypto.randomUUID() },
        },
      );
      if (!response.ok) throw new Error("download_token_failed");
      const payload = (await response.json()) as {
        data?: { url?: string };
      };
      const url = payload.data?.url;
      if (!url) throw new Error("download_url_missing");
      window.location.assign(url);
    } catch {
      toast.error((tAll as unknown as Translate)("errors.unexpected"));
    } finally {
      setPending(false);
    }
  }
  return (
    <Button
      type="button"
      variant="outline"
      onClick={download}
      disabled={pending}
    >
      {pending ? <Spinner /> : null}
      {t("download")}
    </Button>
  );
}
