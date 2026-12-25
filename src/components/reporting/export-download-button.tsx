"use client";
import { useState } from "react";
import { Download01Icon } from "@x1nx3r/altics-react-icons";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { createExportDownloadTokenAction } from "@/lib/reporting/ui-actions";
import { resolveReportingActionError } from "./helpers";
import { downloadSignedExport } from "./signed-download";
import { useClientRequestId } from "./use-client-request-id";
export function ExportDownloadButton({
  exportJobId,
  ready,
  disabledReason,
}: {
  exportJobId: string;
  ready: boolean;
  disabledReason?: string | null;
}) {
  const t = useTranslations("reports");
  const tAll = useTranslations();
  const { keyFor, reset } = useClientRequestId();
  const [fetching, setFetching] = useState(false);
  const hook = useAction(createExportDownloadTokenAction, {
    onSuccess: async ({ data }) => {
      if (!data?.url) {
        setFetching(false);
        toast.error(
          (tAll as unknown as (key: string) => string)("errors.unexpected"),
        );
        return;
      }
      const result = await downloadSignedExport(data.url);
      reset();
      setFetching(false);
      if (result.ok) {
        toast.success(t("exports.messages.downloadStarted"));
      } else {
        toast.error(
          (tAll as unknown as (key: string) => string)(
            resolveReportingActionError(result.code),
          ),
        );
      }
    },
    onError: ({ error }) => {
      reset();
      setFetching(false);
      toast.error(
        (tAll as unknown as (key: string) => string)(
          resolveReportingActionError(error.serverError),
        ),
      );
    },
  });
  const pending = hook.isPending || fetching;
  function handleDownload() {
    if (!ready || pending) return;
    setFetching(true);
    const payload = { exportJobId };
    hook.execute({
      ...payload,
      client_request_id: keyFor(JSON.stringify(payload)),
    });
  }
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={!ready || pending}
      title={
        !ready ? (disabledReason ?? t("exports.notReadyTitle")) : undefined
      }
      onClick={handleDownload}
    >
      {pending ? <Spinner /> : <Download01Icon aria-hidden="true" />}
      {t("exports.download")}
    </Button>
  );
}
