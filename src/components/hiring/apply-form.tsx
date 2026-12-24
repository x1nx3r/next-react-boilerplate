"use client";
import { useState } from "react";
import Link from "next/link";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { FormAlert } from "@/components/auth/form-alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
function idempotencyKey(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return `apply-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
export function ApplyForm({
  tenant,
  vacancyId,
}: {
  tenant: string;
  vacancyId: string;
}) {
  const t = useTranslations("careers");
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  async function handleApply() {
    setError(null);
    setIsPending(true);
    try {
      const response = await fetch(
        `/api/v1/public/${encodeURIComponent(tenant)}/vacancies/${encodeURIComponent(vacancyId)}/apply`,
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "idempotency-key": idempotencyKey(),
          },
          body: JSON.stringify({}),
        },
      );
      if (response.ok) {
        setSubmitted(true);
        toast.success(t("applySuccess"));
        router.refresh();
        return;
      }
      const payload = (await response.json().catch(() => null)) as {
        error?: { code?: string };
      } | null;
      const code = payload?.error?.code ?? "";
      const message =
        code === "DUPLICATE_APPLICATION"
          ? t("applyDuplicate")
          : code === "VACANCY_CLOSED"
            ? t("applyClosed")
            : code === "UNAUTHORIZED"
              ? t("applyUnauthorized")
              : code === "RATE_LIMITED"
                ? t("applyRateLimited")
                : t("applyFailed");
      setError(message);
      toast.error(message);
    } catch {
      const message = t("applyFailed");
      setError(message);
      toast.error(message);
    } finally {
      setIsPending(false);
    }
  }
  return (
    <div className="flex flex-col gap-3">
      <FormAlert message={error} />
      {submitted ? (
        <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          <span>{t("applySuccess")}</span>
          <Button asChild variant="outline" size="sm">
            <Link
              href={
                `/careers/${encodeURIComponent(tenant)}/me/profile` as Route
              }
            >
              {t("viewApplications")}
            </Link>
          </Button>
        </div>
      ) : (
        <div>
          <Button type="button" onClick={handleApply} disabled={isPending}>
            {isPending ? <Spinner /> : null}
            {isPending ? t("applying") : t("apply")}
          </Button>
        </div>
      )}
    </div>
  );
}
