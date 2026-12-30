import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "cn";

/**
 * Groups related form fields with a title and optional description. Used in
 * modals, drawers and full-page forms to replace the old flat long forms.
 */
export function FormSection({
  title,
  description,
  children,
  className,
  contentClassName,
  actions,
}: {
  title?: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  className?: string;
  contentClassName?: string;
  actions?: ReactNode;
}) {
  return (
    <section
      data-slot="form-section"
      className={cn(
        "flex flex-col gap-4 rounded-xl border border-border bg-card p-4 sm:p-5",
        className,
      )}
    >
      {title || description || actions ? (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            {title ? (
              <div className="text-base font-medium tracking-tight">
                {title}
              </div>
            ) : null}
            {description ? (
              <p className="text-sm text-muted-foreground">{description}</p>
            ) : null}
          </div>
          {actions ? <div className="shrink-0">{actions}</div> : null}
        </div>
      ) : null}
      <div
        data-slot="form-section-content"
        className={cn("flex flex-col gap-4", contentClassName)}
      >
        {children}
      </div>
    </section>
  );
}

export function FormSectionGrid({
  className,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot="form-section-grid"
      className={cn("grid gap-4 sm:grid-cols-2", className)}
      {...props}
    />
  );
}

export function FormPageActions({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      data-slot="form-page-actions"
      className={cn(
        "sticky bottom-0 z-10 flex flex-wrap items-center justify-end gap-2 border-t border-border bg-background/95 px-4 py-3 backdrop-blur supports-[backdrop-filter]:bg-background/80 sm:px-6",
        className,
      )}
    >
      {children}
    </div>
  );
}
