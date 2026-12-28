"use client";
import { useAction } from "next-safe-action/hooks";
import { useRouter } from "next/navigation";
import { CheckDone02Icon } from "@x1nx3r/altics-react-icons";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { markAllNotificationsReadAction } from "@/app/(app)/notifications/actions";

export function MarkAllReadButton({
  disabled,
  className,
}: {
  disabled: boolean;
  className?: string;
}) {
  const router = useRouter();
  const t = useTranslations("notifications");
  const tAll = useTranslations();
  const { execute, isPending } = useAction(markAllNotificationsReadAction, {
    onSuccess: () => {
      toast.success(t("markedAllRead"));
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
      disabled={disabled || isPending}
      onClick={() => execute()}
      className={className}
    >
      {isPending ? <Spinner /> : <CheckDone02Icon />}
      {isPending ? t("markingAllRead") : t("markAllRead")}
    </Button>
  );
}
