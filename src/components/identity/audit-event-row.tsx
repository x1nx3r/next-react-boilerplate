"use client";

import { useState } from "react";
import { ChevronDownIcon, ChevronRightIcon } from "@x1nx3r/altics-react-icons";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { TableCell, TableRow } from "@/components/ui/table";

export type AuditEventView = {
  id: string;
  occurredAt: string;
  occurredAtLabel: string;
  actorLabel: string;
  action: string;
  entityType: string;
  entityId: string;
  reason: string | null;
  requestId: string | null;
  ip: string | null;
  sensitive: boolean;
  before: unknown;
  after: unknown;
};

function snapshotText(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

export function AuditEventRow({ event }: { event: AuditEventView }) {
  const t = useTranslations("audit");
  const [open, setOpen] = useState(false);
  const beforeText = snapshotText(event.before);
  const afterText = snapshotText(event.after);
  return (
    <>
      <TableRow>
        <TableCell className="text-sm whitespace-nowrap">
          {event.occurredAtLabel}
        </TableCell>
        <TableCell className="text-sm">{event.actorLabel}</TableCell>
        <TableCell className="font-mono text-xs">{event.action}</TableCell>
        <TableCell className="text-sm">
          <div className="flex flex-col gap-0.5">
            <span>{event.entityType}</span>
            <span className="font-mono text-xs text-muted-foreground">
              {event.entityId}
            </span>
          </div>
        </TableCell>
        <TableCell className="text-right">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-expanded={open}
            onClick={() => setOpen((value) => !value)}
          >
            {open ? <ChevronDownIcon /> : <ChevronRightIcon />}
            {open ? t("detail.collapse") : t("detail.expand")}
          </Button>
        </TableCell>
      </TableRow>
      {open ? (
        <TableRow>
          <TableCell colSpan={5} className="bg-muted/30">
            <div className="flex flex-col gap-4 py-2">
              <div className="grid gap-3 text-sm sm:grid-cols-2 lg:grid-cols-4">
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs text-muted-foreground">
                    {t("detail.reason")}
                  </span>
                  <span>{event.reason ?? "—"}</span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs text-muted-foreground">
                    {t("detail.requestId")}
                  </span>
                  <span className="font-mono text-xs">
                    {event.requestId ?? "—"}
                  </span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs text-muted-foreground">
                    {t("detail.ip")}
                  </span>
                  <span className="font-mono text-xs">{event.ip ?? "—"}</span>
                </div>
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs text-muted-foreground">
                    {t("detail.sensitive")}
                  </span>
                  <span>
                    {event.sensitive
                      ? t("detail.sensitiveYes")
                      : t("detail.sensitiveNo")}
                  </span>
                </div>
              </div>
              <div className="grid gap-4 lg:grid-cols-2">
                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-muted-foreground">
                    {t("detail.before")}
                  </span>
                  {beforeText ? (
                    <pre className="max-h-64 overflow-auto rounded-lg border border-border bg-background p-3 font-mono text-xs whitespace-pre-wrap">
                      {beforeText}
                    </pre>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      {t("detail.empty")}
                    </p>
                  )}
                </div>
                <div className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-muted-foreground">
                    {t("detail.after")}
                  </span>
                  {afterText ? (
                    <pre className="max-h-64 overflow-auto rounded-lg border border-border bg-background p-3 font-mono text-xs whitespace-pre-wrap">
                      {afterText}
                    </pre>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      {t("detail.empty")}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </TableCell>
        </TableRow>
      ) : null}
    </>
  );
}
