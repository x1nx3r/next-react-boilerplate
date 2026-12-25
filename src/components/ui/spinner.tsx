"use client"
import { useTranslations } from "next-intl"
import { cn } from "cn"
import { Loading03Icon as Loader2Icon } from "@x1nx3r/altics-react-icons";
function Spinner({ className, ...props }: React.ComponentProps<"svg">) {
  const t = useTranslations("common")
  return (
    <span
      data-slot="spinner"
      role="status"
      aria-label={t("loading")}
      className="inline-flex"
    >
      <Loader2Icon
        aria-hidden="true"
        className={cn("size-4 animate-spin", className)}
        {...props}
      />
    </span>
  )
}
export { Spinner }
