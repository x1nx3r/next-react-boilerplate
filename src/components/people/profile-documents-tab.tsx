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
import {
  DocumentDownloadButton,
  DocumentUploadDialog,
  type DocumentTypeOptionView,
} from "@/components/people/document-dialogs";
import { APP_TIME_ZONE } from "@/lib/platform/datetime";
import type { EmployeeDocumentView } from "@/lib/people/ui-record-queries";
import { formatFileSize } from "@/lib/people/ui-record-helpers";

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
}: {
  employeeId: string;
  documents: EmployeeDocumentView[];
  documentTypes: DocumentTypeOptionView[];
  locale: string;
  canUpload: boolean;
  selfService?: boolean;
}) {
  const t = await getTranslations("people.detail");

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
            <div className="overflow-x-auto rounded-lg border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("documents.columns.title")}</TableHead>
                    <TableHead>{t("documents.columns.type")}</TableHead>
                    <TableHead>{t("documents.columns.version")}</TableHead>
                    <TableHead>{t("documents.columns.uploadedAt")}</TableHead>
                    <TableHead>{t("documents.columns.size")}</TableHead>
                    <TableHead className="text-right">
                      {t("documents.columns.actions")}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {documents.map((document) => (
                    <TableRow key={document.id}>
                      <TableCell className="font-medium">
                        {document.title || t("documents.untitled")}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-2">
                          <span>{document.documentTypeName}</span>
                          {document.sensitive ? (
                            <Badge variant="secondary">
                              {t("documents.sensitive")}
                            </Badge>
                          ) : null}
                        </div>
                      </TableCell>
                      <TableCell className="text-sm">
                        {document.hasCurrentVersion
                          ? `${t("documents.versionLabel", {
                              version: document.versionNumber ?? 1,
                            })} · ${document.fileName ?? "—"}`
                          : "—"}
                      </TableCell>
                      <TableCell className="text-sm whitespace-nowrap">
                        {formatUploadedAt(document.uploadedAt, locale)}
                      </TableCell>
                      <TableCell className="text-sm whitespace-nowrap">
                        {formatFileSize(document.sizeBytes)}
                      </TableCell>
                      <TableCell className="text-right">
                        {document.hasCurrentVersion ? (
                          <DocumentDownloadButton documentId={document.id} />
                        ) : (
                          "—"
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
