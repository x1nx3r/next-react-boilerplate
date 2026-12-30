"use client";

import { useId, useRef } from "react";
import { Trash02Icon, Upload01Icon } from "@x1nx3r/altics-react-icons";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function FileUploadField({
  id,
  accept,
  disabled = false,
  invalid = false,
  file,
  onFileChange,
  onClear,
  className,
}: {
  id?: string;
  accept?: string;
  disabled?: boolean;
  invalid?: boolean;
  file: File | null;
  onFileChange: (file: File | null) => void;
  onClear?: () => void;
  className?: string;
}) {
  const t = useTranslations("common");
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className={cn("flex min-w-0 flex-col gap-2", className)}>
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept={accept}
        disabled={disabled}
        aria-invalid={invalid}
        className="sr-only"
        onChange={(event) => {
          const selected = event.target.files?.[0] ?? null;
          event.target.value = "";
          onFileChange(selected);
        }}
      />
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={disabled}
          aria-invalid={invalid}
          onClick={() => inputRef.current?.click()}
        >
          <Upload01Icon />
          {file ? t("changeFile") : t("chooseFile")}
        </Button>
        {file ? (
          <>
            <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
              {file.name}
            </span>
            {onClear ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={disabled}
                onClick={onClear}
              >
                <Trash02Icon />
                {t("removeFile")}
              </Button>
            ) : null}
          </>
        ) : null}
      </div>
    </div>
  );
}
