"use client";

import { useRouter } from "next/navigation";
import { StopCircleIcon } from "@x1nx3r/altics-react-icons";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { endMyImpersonationAction } from "@/lib/identity/actions";

export function EndImpersonationButton({ sessionId }: { sessionId: string }) {
  const router = useRouter();
  const t = useTranslations("impersonation");
  const tAll = useTranslations();
  const { execute, isPending } = useAction(endMyImpersonationAction, {
    onSuccess: () => {
      toast.success(t("ended"));
      router.refresh();
    },
    onError: ({ error }) => {
      toast.error(
        (tAll as unknown as (key: string) => string)(
          error.serverError ?? "errors.unexpected",
        ),
      );
    },
  });
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      disabled={isPending}
      onClick={() => execute({ sessionId })}
    >
      {isPending ? <Spinner /> : <StopCircleIcon />}
      {isPending ? t("ending") : t("end")}
    </Button>
  );
}
