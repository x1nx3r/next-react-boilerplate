"use client";
import { CheckIcon } from "@x1nx3r/altics-react-icons";
import { useAction } from "next-safe-action/hooks";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { markNotificationReadAction } from "@/app/(app)/notifications/actions";

export function MarkReadButton({
  notificationId,
  className,
}: {
  notificationId: string;
  className?: string;
}) {
  const router = useRouter();
  const t = useTranslations("notifications");
  const tAll = useTranslations();
  const { execute, isPending } = useAction(markNotificationReadAction, {
    onSuccess: () => {
      toast.success(t("markedRead"));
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
      onClick={() => execute({ notificationId })}
      className={className}
    >
      {isPending ? <Spinner /> : <CheckIcon />}
      {isPending ? t("markingRead") : t("markRead")}
    </Button>
  );
}
