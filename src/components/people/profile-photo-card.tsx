"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera01Icon as Camera } from "@x1nx3r/altics-react-icons";
import { useTranslations } from "next-intl";
import { toast } from "sonner";

import { FormAlert } from "@/components/auth/form-alert";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Spinner } from "@/components/ui/spinner";
import { PROFILE_PHOTO_MAX_UPLOAD_MB } from "@/lib/people/profile-photo-url";
import {
  serverErrorMessageKey,
  serverFieldMessageKey,
} from "@/lib/people/ui-helpers";

type PhotoApiError = {
  error?: {
    code?: unknown;
    fields?: unknown;
  };
};

type PhotoSuccess = {
  data?: {
    photoUrl?: unknown;
  };
};

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function errorFields(body: PhotoApiError): Record<string, string> {
  const fields = body.error?.fields;
  if (!fields || typeof fields !== "object" || Array.isArray(fields)) return {};
  const output: Record<string, string> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (typeof value === "string") output[key] = value;
  }
  return output;
}

export function ProfilePhotoCard({
  employeeId,
  name,
  photoUrl,
  canEdit,
}: {
  employeeId: string;
  name: string;
  photoUrl: string | null;
  canEdit: boolean;
}) {
  const t = useTranslations("people.photo");
  const tAll = useTranslations();
  const translate = tAll as unknown as (key: string) => string;
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploadedUrl, setUploadedUrl] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const currentUrl = uploadedUrl ?? photoUrl;

  function messageForFailure(
    body: PhotoApiError,
    status: number,
    fieldMessages: Record<string, string>,
  ): string {
    const fileError = fieldMessages.file;
    if (fileError === "file_required") return t("errors.fileRequired");
    if (fileError === "file_too_large") {
      return t("errors.tooLarge", { max: PROFILE_PHOTO_MAX_UPLOAD_MB });
    }
    if (fileError === "invalid_image") return t("errors.invalidImage");
    const errorCode =
      typeof body.error?.code === "string" && body.error.code.length > 0
        ? body.error.code
        : status === 401
          ? "UNAUTHORIZED"
          : status === 403
            ? "FORBIDDEN_SCOPE"
            : status === 404
              ? "NOT_FOUND"
              : status === 422
                ? "VALIDATION_FAILED"
                : "errors.unexpected";
    if (typeof fieldMessages.photoDocumentId === "string") {
      return translate(
        serverFieldMessageKey(fieldMessages.photoDocumentId, errorCode),
      );
    }
    return translate(serverErrorMessageKey(errorCode));
  }

  async function uploadFile(file: File) {
    setFormError(null);
    setPending(true);
    try {
      const body = new FormData();
      body.append("file", file);
      const response = await fetch(
        `/api/v1/employees/${encodeURIComponent(employeeId)}/photo`,
        {
          method: "POST",
          headers: { "Idempotency-Key": crypto.randomUUID() },
          body,
        },
      );
      let json: PhotoApiError & PhotoSuccess = {};
      try {
        json = (await response.json()) as PhotoApiError & PhotoSuccess;
      } catch {
        json = {};
      }
      if (!response.ok) {
        setFormError(
          messageForFailure(json, response.status, errorFields(json)),
        );
        return;
      }
      const nextUrl = json.data?.photoUrl;
      if (typeof nextUrl === "string" && nextUrl.length > 0) {
        setUploadedUrl(nextUrl);
      }
      toast.success(t("updated"));
      router.refresh();
    } catch {
      setFormError(translate("errors.unexpected"));
    } finally {
      setPending(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <Card size="sm" className="rounded-2xl">
      <CardHeader>
        <CardTitle>{t("title")}</CardTitle>
        <CardDescription>
          {canEdit
            ? t("hint", { max: PROFILE_PHOTO_MAX_UPLOAD_MB })
            : t("managed")}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <Avatar className="size-16 shrink-0 rounded-nested-2xl ring-1 ring-border/60 sm:size-20">
          {currentUrl ? (
            <AvatarImage
              key={currentUrl}
              src={currentUrl}
              alt={t("alt", { name })}
              className="rounded-nested-2xl"
            />
          ) : null}
          <AvatarFallback className="rounded-nested-2xl bg-primary/10 text-xl text-primary sm:text-2xl">
            {initials(name)}
          </AvatarFallback>
        </Avatar>
        <div className="flex min-w-0 flex-1 flex-col items-stretch gap-2 sm:items-start">
          {canEdit ? (
            <>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-11 w-full sm:h-8 sm:w-auto"
                disabled={pending}
                onClick={() => inputRef.current?.click()}
              >
                {pending ? (
                  <Spinner data-icon="inline-start" />
                ) : (
                  <Camera data-icon="inline-start" />
                )}
                {pending
                  ? t("uploading")
                  : currentUrl
                    ? t("change")
                    : t("upload")}
              </Button>
              <input
                ref={inputRef}
                type="file"
                accept="image/png,image/jpeg"
                className="sr-only"
                aria-label={t("upload")}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  if (file) void uploadFile(file);
                }}
              />
            </>
          ) : null}
          {!currentUrl && !canEdit ? (
            <p className="text-sm text-muted-foreground">{t("empty")}</p>
          ) : null}
          <FormAlert message={formError} />
        </div>
      </CardContent>
    </Card>
  );
}
