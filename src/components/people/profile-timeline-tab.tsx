import { getTranslations } from "next-intl/server";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { SerializedEmploymentEvent } from "@/lib/people/employment-event-serializer";
import {
  EventCancelDialog,
  EventCreateDialog,
  type EventFormOptions,
} from "@/components/people/event-dialogs";
import {
  EMPLOYMENT_EVENT_TYPES,
  eventStatusVariant,
} from "@/lib/people/ui-record-helpers";

const TIMELINE_EVENT_TYPES: ReadonlySet<string> = new Set([
  ...EMPLOYMENT_EVENT_TYPES,
  "JOIN",
  "REHIRE",
]);
const TIMELINE_EVENT_STATUSES: ReadonlySet<string> = new Set([
  "PENDING_APPROVAL",
  "SCHEDULED",
  "APPLIED",
  "REJECTED",
  "CANCELLED",
]);

function formatDate(value: string, locale: string): string {
  const date = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale === "id" ? "id-ID" : "en-US", {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(date);
}

export async function ProfileTimelineTab({
  employeeId,
  events,
  locale,
  canCreate,
  options,
}: {
  employeeId: string;
  events: SerializedEmploymentEvent[];
  locale: string;
  canCreate: boolean;
  options: EventFormOptions;
}) {
  const t = await getTranslations("people.detail");
  const tText = t as unknown as (key: string) => string;

  return (
    <div className="flex flex-col gap-4">
      {canCreate ? (
        <div className="flex justify-end">
          <EventCreateDialog employeeId={employeeId} options={options} />
        </div>
      ) : null}
      <Card>
        <CardHeader>
          <CardTitle>{t("timeline.title")}</CardTitle>
        </CardHeader>
        <CardContent>
          {events.length === 0 ? (
            <Empty className="border border-dashed">
              <EmptyHeader>
                <EmptyTitle>{t("timeline.emptyTitle")}</EmptyTitle>
                <EmptyDescription>
                  {t("timeline.emptyDescription")}
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("timeline.columns.effectiveDate")}</TableHead>
                    <TableHead>{t("timeline.columns.event")}</TableHead>
                    <TableHead>{t("timeline.columns.reason")}</TableHead>
                    <TableHead>{t("timeline.columns.status")}</TableHead>
                    <TableHead>{t("timeline.columns.document")}</TableHead>
                    {canCreate ? (
                      <TableHead className="text-right">
                        {t("timeline.columns.actions")}
                      </TableHead>
                    ) : null}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {events.map((event) => {
                    const typeLabel = TIMELINE_EVENT_TYPES.has(event.eventType)
                      ? tText(`events.types.${event.eventType}`)
                      : event.eventType;
                    const statusLabel = TIMELINE_EVENT_STATUSES.has(
                      event.status,
                    )
                      ? tText(`events.statuses.${event.status}`)
                      : event.status;
                    const cancellable =
                      canCreate &&
                      (event.status === "PENDING_APPROVAL" ||
                        event.status === "SCHEDULED");
                    return (
                      <TableRow key={event.eventId}>
                        <TableCell className="whitespace-nowrap">
                          {formatDate(event.effectiveDate, locale)}
                        </TableCell>
                        <TableCell className="font-medium">
                          {typeLabel}
                        </TableCell>
                        <TableCell className="max-w-xs text-sm">
                          {event.reason}
                        </TableCell>
                        <TableCell>
                          <Badge variant={eventStatusVariant(event.status)}>
                            {statusLabel}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-sm">
                          {event.documentId
                            ? t("timeline.documentAttached")
                            : "—"}
                        </TableCell>
                        {canCreate ? (
                          <TableCell className="text-right">
                            {cancellable ? (
                              <EventCancelDialog
                                employeeId={employeeId}
                                eventId={event.eventId}
                                eventLabel={typeLabel}
                                effectiveDate={formatDate(
                                  event.effectiveDate,
                                  locale,
                                )}
                              />
                            ) : (
                              "—"
                            )}
                          </TableCell>
                        ) : null}
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
