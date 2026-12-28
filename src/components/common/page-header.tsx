import { cn } from "cn";

export function PageHeader({
  title,
  description,
  actions,
  hideIntroOnMobile = false,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  hideIntroOnMobile?: boolean;
}) {
  return (
    <div
      className={cn(
        hideIntroOnMobile
          ? "contents md:flex md:flex-row md:items-start md:justify-between md:gap-3"
          : "flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between",
      )}
    >
      <div
        className={cn(
          "flex min-w-0 flex-col gap-1.5",
          hideIntroOnMobile && "max-md:sr-only",
        )}
      >
        <h1 className="text-2xl font-light tracking-[-0.03em] text-balance sm:text-3xl">
          {title}
        </h1>
        {description ? (
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
          {actions}
        </div>
      ) : null}
    </div>
  );
}
