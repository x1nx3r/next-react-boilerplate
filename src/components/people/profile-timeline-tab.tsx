import { getTranslations } from "next-intl/server";
import { DataTable } from "@/components/data-table/data-table";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from "@/components/ui/empty";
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
import type { DataTableColumn } from "@/lib/table/columns";
import { filterAndSortTableRows } from "@/lib/table/in-memory";
import { parseTableQuery, type TableRawSearchParams } from "@/lib/table/query";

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
  tableParams = {},
}: {
  employeeId: string;
  events: SerializedEmploymentEvent[];
  locale: string;
  canCreate: boolean;
  options: EventFormOptions;
  tableParams?: TableRawSearchParams;
}) {
  const t = await getTranslations("people.detail");
  const tText = t as unknown as (key: string) => string;
  const typeLabelFor = (type: string) =>
    TIMELINE_EVENT_TYPES.has(type) ? tText(`events.types.${type}`) : type;
  const statusLabelFor = (status: string) =>
    TIMELINE_EVENT_STATUSES.has(status)
      ? tText(`events.statuses.${status}`)
      : status;
  const eventTypeValues = [...new Set(events.map((event) => event.eventType))];
  const statusValues = [...new Set(events.map((event) => event.status))];
  const columns: DataTableColumn<SerializedEmploymentEvent>[] = [
    {
      key: "effectiveDate",
      header: t("timeline.columns.effectiveDate"),
      type: "date",
      sortKey: "effectiveDate",
      render: (event) => formatDate(event.effectiveDate, locale),
    },
    {
      key: "event",
      header: t("timeline.columns.event"),
      type: "enum",
      sortKey: "eventType",
      filter: {
        kind: "enum",
        options: eventTypeValues.map((value) => ({
          value,
          label: typeLabelFor(value),
        })),
      },
      className: "font-medium",
      render: (event) => typeLabelFor(event.eventType),
    },
    {
      key: "reason",
      header: t("timeline.columns.reason"),
      type: "longText",
      sortKey: null,
      className: "max-w-xs",
      render: (event) => event.reason,
    },
    {
      key: "status",
      header: t("timeline.columns.status"),
      type: "enum",
      sortKey: "status",
      filter: {
        kind: "enum",
        options: statusValues.map((value) => ({
          value,
          label: statusLabelFor(value),
        })),
      },
      render: (event) => (
        <Badge variant={eventStatusVariant(event.status)}>
          {statusLabelFor(event.status)}
        </Badge>
      ),
    },
    {
      key: "document",
      header: t("timeline.columns.document"),
      type: "boolean",
      sortKey: "document",
      render: (event) =>
        event.documentId ? t("timeline.documentAttached") : "—",
    },
  ];
  if (canCreate) {
    columns.push({
      key: "actions",
      header: t("timeline.columns.actions"),
      type: "actions",
      sortKey: null,
      align: "right",
      render: (event) => {
        const cancellable =
          event.status === "PENDING_APPROVAL" || event.status === "SCHEDULED";
        return cancellable ? (
          <EventCancelDialog
            employeeId={employeeId}
            eventId={event.eventId}
            eventLabel={typeLabelFor(event.eventType)}
            effectiveDate={formatDate(event.effectiveDate, locale)}
          />
        ) : (
          "—"
        );
      },
    });
  }
  const tableQuery = parseTableQuery(tableParams, columns);
  const filteredEvents = filterAndSortTableRows(events, {
    query: tableQuery,
    columns,
    getValue: (event, key) => {
      switch (key) {
        case "effectiveDate":
          return event.effectiveDate;
        case "event":
        case "eventType":
          return event.eventType;
        case "reason":
          return event.reason;
        case "status":
          return event.status;
        case "document":
          return Boolean(event.documentId);
        default:
          return null;
      }
    },
  });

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
            <DataTable
              columns={columns}
              rows={filteredEvents}
              rowKey={(event) => event.eventId}
              query={tableQuery}
              label={t("timeline.title")}
              resultCount={filteredEvents.length}
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
