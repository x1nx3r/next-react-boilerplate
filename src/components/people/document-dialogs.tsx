"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { PlusIcon } from "@x1nx3r/altics-react-icons";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { FormAlert } from "@/components/auth/form-alert";
import { FileUploadField } from "@/components/common/file-upload-field";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import {
  serverErrorMessageKey,
  serverFieldMessageKey,
} from "@/lib/people/ui-helpers";

type Translate = (key: string) => string;

export type DocumentTypeOptionView = {
  id: string;
  code: string;
  name: string;
  sensitive: boolean;
};

type ApiErrorBody = {
  error?: {
    code?: unknown;
    fields?: unknown;
  };
};

function apiErrorCode(status: number, body: ApiErrorBody): string {
  const code = body.error?.code;
  if (typeof code === "string" && code.length > 0) return code;
  if (status === 403) return "FORBIDDEN_SCOPE";
  if (status === 404) return "NOT_FOUND";
  if (status === 422) return "VALIDATION_FAILED";
  return "errors.unexpected";
}

function apiErrorFields(body: ApiErrorBody): Record<string, string> {
  const fields = body.error?.fields;
  if (!fields || typeof fields !== "object" || Array.isArray(fields)) return {};
  const output: Record<string, string> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (typeof value === "string") output[key] = value;
  }
  return output;
}

export function DocumentUploadDialog({
  employeeId,
  documentTypes,
  mode = "employee",
}: {
  employeeId: string;
  documentTypes: DocumentTypeOptionView[];
  mode?: "employee" | "self";
}) {
  const t = useTranslations("people.detail.documents");
  const tAll = useTranslations();
  const translate = tAll as unknown as Translate;
  const router = useRouter();
  const contextKey = `${employeeId}:${documentTypes.map((type) => type.code).join(",")}`;
  const defaultTypeCode = documentTypes[0]?.code ?? "";
  const [open, setOpen] = useState(false);
  const [fileInputKey, setFileInputKey] = useState(0);
  const [pending, setPending] = useState(false);
  const [draft, setDraft] = useState({
    contextKey,
    file: null as File | null,
    documentTypeCode: defaultTypeCode,
    title: "",
  });
  const [errorState, setErrorState] = useState({
    contextKey,
    formError: null as string | null,
    fieldErrors: {} as Record<string, string>,
  });
  const activeDraft =
    draft.contextKey === contextKey
      ? draft
      : {
          contextKey,
          file: null as File | null,
          documentTypeCode: defaultTypeCode,
          title: "",
        };
  const activeErrors =
    errorState.contextKey === contextKey
      ? errorState
      : {
          contextKey,
          formError: null as string | null,
          fieldErrors: {} as Record<string, string>,
        };
  const file = activeDraft.file;
  const documentTypeCode = activeDraft.documentTypeCode;
  const title = activeDraft.title;
  const formError = activeErrors.formError;
  const fieldErrors = activeErrors.fieldErrors;

  function resetForm() {
    setDraft({
      contextKey,
      file: null,
      documentTypeCode: defaultTypeCode,
      title: "",
    });
    setErrorState({ contextKey, formError: null, fieldErrors: {} });
    setFileInputKey((current) => current + 1);
  }

  async function submit() {
    const errors: Record<string, string> = {};
    if (!file) errors.file = t("fileRequired");
    if (!documentTypeCode) errors.documentTypeCode = t("typeRequired");
    setErrorState({ contextKey, formError: null, fieldErrors: errors });
    if (Object.keys(errors).length > 0 || !file) return;
    setPending(true);
    try {
      const body = new FormData();
      body.append("file", file);
      body.append("documentTypeCode", documentTypeCode);
      if (mode !== "self") {
        body.append("entityType", "EMPLOYEE");
        body.append("entityId", employeeId);
      }
      if (title.trim().length > 0) body.append("title", title.trim());
      const response = await fetch(
        mode === "self" ? "/api/v1/me/documents" : "/api/v1/documents",
        {
          method: "POST",
          headers: { "Idempotency-Key": crypto.randomUUID() },
          body,
        },
      );
      let json: ApiErrorBody = {};
      try {
        json = (await response.json()) as ApiErrorBody;
      } catch {
        json = {};
      }
      if (!response.ok) {
        const code = apiErrorCode(response.status, json);
        const message = translate(serverErrorMessageKey(code));
        const mapped: Record<string, string> = {};
        for (const [field, value] of Object.entries(apiErrorFields(json))) {
          mapped[field] = translate(serverFieldMessageKey(value, code));
        }
        setErrorState({
          contextKey,
          formError: message,
          fieldErrors: Object.keys(mapped).length > 0 ? mapped : {},
        });
        return;
      }
      toast.success(t("uploadSuccess"));
      resetForm();
      setOpen(false);
      router.refresh();
    } catch {
      setErrorState({
        contextKey,
        formError: translate("errors.unexpected"),
        fieldErrors: {},
      });
    } finally {
      setPending(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) resetForm();
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button type="button" size="sm">
          <PlusIcon />
          {t("uploadTrigger")}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("uploadTitle")}</DialogTitle>
          <DialogDescription>{t("uploadDescription")}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <FormAlert message={formError} />
          <Field data-invalid={!!fieldErrors.file}>
            <FieldLabel htmlFor={`document-file-${employeeId}`}>
              {t("file")}
            </FieldLabel>
            <FileUploadField
              key={fileInputKey}
              id={`document-file-${employeeId}`}
              accept=".pdf,.png,.jpg,.jpeg,.docx,.xlsx"
              invalid={!!fieldErrors.file}
              file={file}
              onFileChange={(nextFile) => {
                setDraft({
                  ...activeDraft,
                  file: nextFile,
                });
                const nextErrors = { ...fieldErrors };
                delete nextErrors.file;
                setErrorState({
                  contextKey,
                  formError,
                  fieldErrors: nextErrors,
                });
              }}
              onClear={() => {
                setDraft({ ...activeDraft, file: null });
              }}
            />
            <FieldError>{fieldErrors.file}</FieldError>
          </Field>
          <Field data-invalid={!!fieldErrors.documentTypeCode}>
            <FieldLabel htmlFor={`document-type-${employeeId}`}>
              {t("documentType")}
            </FieldLabel>
            <Select
              value={documentTypeCode || "none"}
              onValueChange={(value) =>
                setDraft({
                  ...activeDraft,
                  documentTypeCode: value === "none" ? "" : value,
                })
              }
            >
              <SelectTrigger
                id={`document-type-${employeeId}`}
                className="w-full"
                aria-invalid={!!fieldErrors.documentTypeCode}
              >
                <SelectValue placeholder={t("documentTypePlaceholder")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">
                  {t("documentTypePlaceholder")}
                </SelectItem>
                {documentTypes.map((type) => (
                  <SelectItem key={type.id} value={type.code}>
                    {type.name} ({type.code})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FieldError>{fieldErrors.documentTypeCode}</FieldError>
          </Field>
          <Field data-invalid={!!fieldErrors.title}>
            <FieldLabel htmlFor={`document-title-${employeeId}`}>
              {t("title")}
            </FieldLabel>
            <Input
              id={`document-title-${employeeId}`}
              value={title}
              onChange={(event) =>
                setDraft({ ...activeDraft, title: event.target.value })
              }
              placeholder={t("titlePlaceholder")}
              aria-invalid={!!fieldErrors.title}
            />
            <FieldError>{fieldErrors.title}</FieldError>
          </Field>
        </div>
        <DialogFooter>
          <Button
            type="button"
            variant="ghost"
            onClick={() => setOpen(false)}
            disabled={pending}
          >
            {tAll("common.cancel")}
          </Button>
          <Button
            type="button"
            onClick={() => void submit()}
            disabled={pending}
          >
            {pending ? <Spinner /> : null}
            {pending ? t("uploadPending") : t("uploadSubmit")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function DocumentDownloadButton({ documentId }: { documentId: string }) {
  const t = useTranslations("people.detail.documents");
  const tAll = useTranslations();
  const translate = tAll as unknown as Translate;
  const [pending, setPending] = useState(false);

  async function download() {
    setPending(true);
    try {
      const response = await fetch(
        `/api/v1/documents/${encodeURIComponent(documentId)}/download-token`,
        {
          method: "POST",
          headers: { "Idempotency-Key": crypto.randomUUID() },
        },
      );
      let json: ApiErrorBody & { data?: { url?: unknown } } = {};
      try {
        json = (await response.json()) as ApiErrorBody & {
          data?: { url?: unknown };
        };
      } catch {
        json = {};
      }
      if (!response.ok) {
        const code = apiErrorCode(response.status, json);
        toast.error(translate(serverErrorMessageKey(code)));
        return;
      }
      const url = json.data?.url;
      if (typeof url !== "string" || url.length === 0) {
        toast.error(t("downloadError"));
        return;
      }
      window.open(url, "_blank", "noopener,noreferrer");
    } catch {
      toast.error(translate("errors.unexpected"));
    } finally {
      setPending(false);
    }
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={() => void download()}
      disabled={pending}
    >
      {pending ? <Spinner /> : null}
      {t("download")}
    </Button>
  );
}
