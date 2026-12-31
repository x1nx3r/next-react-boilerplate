import Link from "next/link";
import type { Route } from "next";
import { ChevronRightIcon } from "@x1nx3r/altics-react-icons";
import { Card, CardContent } from "@/components/ui/card";
import type { AppIcon } from "@/types/icon";

export function ModuleCard({
  href,
  icon: Icon,
  title,
  description,
}: {
  href: string;
  icon: AppIcon;
  title: string;
  description: string;
}) {
  return (
    <Link
      href={href as Route}
      className="group block h-full rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
    >
      <Card
        size="sm"
        className="h-full transition-colors group-hover:bg-muted/35 group-hover:ring-primary/30"
      >
        <CardContent className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Icon aria-hidden="true" className="size-5" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="text-sm font-medium">{title}</span>
            <span className="text-xs leading-relaxed text-muted-foreground">
              {description}
            </span>
          </span>
          <ChevronRightIcon
            aria-hidden="true"
            className="mt-1 size-4 shrink-0 text-muted-foreground transition-transform group-active:translate-x-0.5 motion-safe:group-hover:translate-x-0.5"
          />
        </CardContent>
      </Card>
    </Link>
  );
}
