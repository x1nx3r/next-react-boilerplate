"use client";

import { useRouter } from "next/navigation";
import { StopCircleIcon } from "@x1nx3r/altics-react-icons";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { stopImpersonationAction } from "@/lib/identity/actions";

export function StopImpersonationButton({ sessionId }: { sessionId: string }) {
  const router = useRouter();
  const t = useTranslations("users.impersonation");
  const tAll = useTranslations("users.messages");
  const tRoot = useTranslations();
  const { execute, isPending } = useAction(stopImpersonationAction, {
    onSuccess: () => {
      toast.success(tAll("impersonationStopped"));
      router.refresh();
    },
    onError: ({ error }) => {
      toast.error(
        (tRoot as unknown as (key: string) => string)(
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
      {t("stop")}
    </Button>
  );
}
