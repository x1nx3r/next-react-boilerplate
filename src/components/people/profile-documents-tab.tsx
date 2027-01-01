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
import {
  DocumentDownloadButton,
  DocumentUploadDialog,
  type DocumentTypeOptionView,
} from "@/components/people/document-dialogs";
import { APP_TIME_ZONE } from "@/lib/platform/datetime";
import type { EmployeeDocumentView } from "@/lib/people/ui-record-queries";
import { formatFileSize } from "@/lib/people/ui-record-helpers";
import type { DataTableColumn } from "@/lib/table/columns";
import { filterAndSortTableRows } from "@/lib/table/in-memory";
import { parseTableQuery, type TableRawSearchParams } from "@/lib/table/query";

function formatUploadedAt(
  value: string | null,
  locale: string,
  timeZone: string = APP_TIME_ZONE,
): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(locale === "id" ? "id-ID" : "en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone,
  }).format(date);
}

export async function ProfileDocumentsTab({
  employeeId,
  documents,
  documentTypes,
  locale,
  canUpload,
  selfService = false,
  tableParams = {},
}: {
  employeeId: string;
  documents: EmployeeDocumentView[];
  documentTypes: DocumentTypeOptionView[];
  locale: string;
  canUpload: boolean;
  selfService?: boolean;
  tableParams?: TableRawSearchParams;
}) {
  const t = await getTranslations("people.detail");
  const typeValues = [...new Set(documents.map((doc) => doc.documentTypeName))];
  const columns: DataTableColumn<EmployeeDocumentView>[] = [
    {
      key: "title",
      header: t("documents.columns.title"),
      type: "text",
      sortKey: "title",
      className: "font-medium",
      render: (document) => document.title || t("documents.untitled"),
    },
    {
      key: "type",
      header: t("documents.columns.type"),
      type: "enum",
      sortKey: "type",
      filter: {
        kind: "enum",
        options: typeValues.map((value) => ({ value, label: value })),
      },
      render: (document) => (
        <div className="flex flex-wrap items-center gap-2">
          <span>{document.documentTypeName}</span>
          {document.sensitive ? (
            <Badge variant="secondary">{t("documents.sensitive")}</Badge>
          ) : null}
        </div>
      ),
    },
    {
      key: "version",
      header: t("documents.columns.version"),
      type: "number",
      sortKey: "versionNumber",
      render: (document) =>
        document.hasCurrentVersion
          ? `${t("documents.versionLabel", {
              version: document.versionNumber ?? 1,
            })} · ${document.fileName ?? "—"}`
          : "—",
    },
    {
      key: "uploadedAt",
      header: t("documents.columns.uploadedAt"),
      type: "datetime",
      sortKey: "uploadedAt",
      render: (document) => formatUploadedAt(document.uploadedAt, locale),
    },
    {
      key: "size",
      header: t("documents.columns.size"),
      type: "number",
      sortKey: "sizeBytes",
      align: "right",
      render: (document) => formatFileSize(document.sizeBytes),
    },
    {
      key: "actions",
      header: t("documents.columns.actions"),
      type: "actions",
      sortKey: null,
      align: "right",
      render: (document) =>
        document.hasCurrentVersion ? (
          <DocumentDownloadButton documentId={document.id} />
        ) : (
          "—"
        ),
    },
  ];
  const tableQuery = parseTableQuery(tableParams, columns);
  const filteredDocuments = filterAndSortTableRows(documents, {
    query: tableQuery,
    columns,
    getValue: (document, key) => {
      switch (key) {
        case "title":
          return document.title ?? "";
        case "type":
          return document.documentTypeName;
        case "version":
        case "versionNumber":
          return document.versionNumber;
        case "uploadedAt":
          return document.uploadedAt;
        case "size":
        case "sizeBytes":
          return document.sizeBytes;
        default:
          return null;
      }
    },
  });

  return (
    <div className="flex flex-col gap-4">
      {canUpload ? (
        <div className="flex justify-end">
          <DocumentUploadDialog
            employeeId={employeeId}
            documentTypes={documentTypes}
            mode={selfService ? "self" : "employee"}
          />
        </div>
      ) : null}
      <Card>
        <CardHeader>
          <CardTitle>{t("documents.title")}</CardTitle>
        </CardHeader>
        <CardContent>
          {documents.length === 0 ? (
            <Empty className="border border-dashed">
              <EmptyHeader>
                <EmptyTitle>{t("documents.emptyTitle")}</EmptyTitle>
                <EmptyDescription>
                  {t("documents.emptyDescription")}
                </EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <DataTable
              columns={columns}
              rows={filteredDocuments}
              rowKey={(document) => document.id}
              query={tableQuery}
              label={t("documents.title")}
              resultCount={filteredDocuments.length}
            />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
