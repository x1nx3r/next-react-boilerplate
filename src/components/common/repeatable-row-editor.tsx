import type { ReactNode } from "react";
import { PlusIcon } from "@x1nx3r/altics-react-icons";
import { Button } from "@/components/ui/button";
import { cn } from "cn";

/**
 * Card wrapper for one row in a repeatable form section. Keeps add/remove
 * controls and row numbering consistent across vacancy stages, goals, plan
 * items, workflow steps and allowance rows.
 */
export function RepeatableRowEditor({
  index,
  title,
  actions,
  children,
  className,
}: {
  index: number;
  title?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      data-slot="repeatable-row"
      className={cn(
        "flex flex-col gap-4 rounded-lg border border-border bg-background p-4",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium">{title ?? `${index + 1}`}</p>
        {actions ? (
          <div className="flex items-center gap-2">{actions}</div>
        ) : null}
      </div>
      {children}
    </div>
  );
}

export function AddRowButton({
  onClick,
  children,
  disabled,
}: {
  onClick: () => void;
  children: ReactNode;
  disabled?: boolean;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={onClick}
      disabled={disabled}
    >
      <PlusIcon />
      {children}
    </Button>
  );
}
