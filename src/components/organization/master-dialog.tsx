"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Edit01Icon, PlusIcon } from "@x1nx3r/altics-react-icons";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { FormAlert } from "@/components/auth/form-alert";
import { FormSection } from "@/components/common/form-section";
import { DialogErrorBoundary } from "./dialog-error-boundary";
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
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  createMasterValueAction,
  updateMasterValueAction,
} from "@/lib/people/ui-org-actions";
import {
  buildMasterParentOptions,
  translateOrganizationFieldError,
} from "./helpers";
import {
  masterValueFormSchema,
  resolveOrganizationActionError,
  type MasterValueFormValues,
} from "./schemas";
import type { MasterTypeValue, MasterValueOption } from "./types";

type Translate = (key: string) => string;

type FormErrorState = {
  message: string;
  context: {
    mode: "create" | "edit";
    type: MasterTypeValue;
    masterId: string | null;
    values: MasterValueOption[];
  };
};

const EMPTY_DEFAULTS = (type: MasterTypeValue): MasterValueFormValues => ({
  type,
  code: "",
  name: "",
  rank: null,
  description: "",
  parentId: null,
  active: true,
});

export function MasterDialog({
  mode,
  type,
  master,
  values,
}: {
  mode: "create" | "edit";
  type: MasterTypeValue;
  master?: MasterValueOption;
  values: MasterValueOption[];
}) {
  const router = useRouter();
  const t = useTranslations("organization.masters");
  const tOrg = useTranslations("organization");
  const tAll = useTranslations();
  const tValidation = useTranslations("validation");
  const [open, setOpen] = useState(false);
  const [formError, setFormError] = useState<FormErrorState | null>(null);

  const form = useForm<MasterValueFormValues>({
    resolver: zodResolver(masterValueFormSchema),
    defaultValues:
      mode === "edit" && master
        ? {
            type: master.type,
            code: master.code,
            name: master.name,
            rank: master.rank,
            description: master.description ?? "",
            parentId: master.parentId,
            active: master.active,
          }
        : EMPTY_DEFAULTS(type),
  });
  const masterId = master?.id ?? null;
  const formErrorContext = useMemo(
    () => ({ mode, type, masterId, values }),
    [mode, type, masterId, values],
  );
  const visibleFormError =
    formError && formError.context === formErrorContext
      ? formError.message
      : null;
  useEffect(() => {
    if (mode === "create") {
      form.reset(EMPTY_DEFAULTS(type));
    } else if (master) {
      form.reset({
        type: master.type,
        code: master.code,
        name: master.name,
        rank: master.rank,
        description: master.description ?? "",
        parentId: master.parentId,
        active: master.active,
      });
    }
  }, [mode, type, masterId, master, values, form]);
  const parentId = useWatch({ control: form.control, name: "parentId" });
  const active = useWatch({ control: form.control, name: "active" });
  const parentOptions = useMemo(
    () => buildMasterParentOptions(values, master?.id),
    [values, master],
  );
  const fieldError = (message?: string) =>
    translateOrganizationFieldError(
      message,
      tValidation as unknown as Translate,
      tOrg as unknown as Translate,
    );

  const createHook = useAction(createMasterValueAction, {
    onSuccess: () => {
      toast.success(tOrg("messages.masterSaved"));
      form.reset(EMPTY_DEFAULTS(type));
      setOpen(false);
      router.refresh();
    },
    onError: ({ error }) =>
      setFormError({
        message: (tAll as unknown as Translate)(
          resolveOrganizationActionError(error.serverError),
        ),
        context: formErrorContext,
      }),
  });
  const updateHook = useAction(updateMasterValueAction, {
    onSuccess: () => {
      toast.success(tOrg("messages.masterUpdated"));
      setOpen(false);
      router.refresh();
    },
    onError: ({ error }) =>
      setFormError({
        message: (tAll as unknown as Translate)(
          resolveOrganizationActionError(error.serverError),
        ),
        context: formErrorContext,
      }),
  });
  const isPending =
    mode === "create" ? createHook.isPending : updateHook.isPending;

  function onSubmit(values: MasterValueFormValues) {
    setFormError(null);
    if (mode === "edit" && master) {
      updateHook.execute({
        masterValueId: master.id,
        name: values.name,
        rank: values.rank,
        description: values.description,
        parentId: values.parentId,
        active: values.active,
      });
      return;
    }
    createHook.execute({ ...values, type });
  }

  const title = mode === "create" ? t("createTitle") : t("editTitle");
  const description =
    mode === "create" ? t("createDescription") : t("editDescription");

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setFormError(null);
      }}
    >
      <DialogTrigger asChild>
        {mode === "create" ? (
          <Button type="button" size="sm">
            <PlusIcon />
            {t("create")}
          </Button>
        ) : (
          <Button type="button" variant="outline" size="sm">
            <Edit01Icon />
            {tAll("common.edit")}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogErrorBoundary fallbackMessage={tAll("errors.unexpected")}>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
            <FieldGroup className="gap-4">
              <FormAlert message={visibleFormError} />
              <FormSection title={t("sections.value")}>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field data-invalid={!!form.formState.errors.code}>
                    <FieldLabel htmlFor={`master-${mode}-code`}>
                      {t("code")}
                    </FieldLabel>
                    <Input
                      id={`master-${mode}-code`}
                      aria-invalid={!!form.formState.errors.code}
                      disabled={mode === "edit"}
                      {...form.register("code")}
                    />
                    <FieldError>
                      {fieldError(form.formState.errors.code?.message)}
                    </FieldError>
                  </Field>
                  <Field data-invalid={!!form.formState.errors.rank}>
                    <FieldLabel htmlFor={`master-${mode}-rank`}>
                      {t("rank")}
                    </FieldLabel>
                    <Input
                      id={`master-${mode}-rank`}
                      type="number"
                      step={1}
                      aria-invalid={!!form.formState.errors.rank}
                      {...form.register("rank", {
                        setValueAs: (value: unknown) => {
                          if (value === null || value === undefined)
                            return null;
                          const trimmed = String(value).trim();
                          if (trimmed === "") return null;
                          return Number(trimmed);
                        },
                      })}
                    />
                    <FieldError>
                      {fieldError(form.formState.errors.rank?.message)}
                    </FieldError>
                  </Field>
                </div>
                <Field data-invalid={!!form.formState.errors.name}>
                  <FieldLabel htmlFor={`master-${mode}-name`}>
                    {t("name")}
                  </FieldLabel>
                  <Input
                    id={`master-${mode}-name`}
                    aria-invalid={!!form.formState.errors.name}
                    {...form.register("name")}
                  />
                  <FieldError>
                    {fieldError(form.formState.errors.name?.message)}
                  </FieldError>
                </Field>
                <Field data-invalid={!!form.formState.errors.parentId}>
                  <FieldLabel htmlFor={`master-${mode}-parent`}>
                    {t("parent")}
                  </FieldLabel>
                  <Select
                    value={parentId ?? "none"}
                    onValueChange={(value) =>
                      form.setValue(
                        "parentId",
                        value === "none" ? null : value,
                        {
                          shouldValidate: true,
                        },
                      )
                    }
                  >
                    <SelectTrigger
                      id={`master-${mode}-parent`}
                      className="w-full"
                    >
                      <SelectValue placeholder={t("parentNone")} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">{t("parentNone")}</SelectItem>
                      {parentOptions.map((option) => (
                        <SelectItem key={option.id} value={option.id}>
                          {option.depth > 0
                            ? `${"— ".repeat(option.depth)}${option.label}`
                            : option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FieldError>
                    {fieldError(form.formState.errors.parentId?.message)}
                  </FieldError>
                </Field>
              </FormSection>
              <FormSection title={t("sections.details")}>
                <Field data-invalid={!!form.formState.errors.description}>
                  <FieldLabel htmlFor={`master-${mode}-description`}>
                    {t("description")}
                  </FieldLabel>
                  <Textarea
                    id={`master-${mode}-description`}
                    aria-invalid={!!form.formState.errors.description}
                    {...form.register("description")}
                  />
                  <FieldError>
                    {fieldError(form.formState.errors.description?.message)}
                  </FieldError>
                </Field>
                {mode === "edit" ? (
                  <Field
                    orientation="horizontal"
                    data-invalid={!!form.formState.errors.active}
                  >
                    <FieldLabel htmlFor={`master-${mode}-active`}>
                      {t("active")}
                    </FieldLabel>
                    <Switch
                      id={`master-${mode}-active`}
                      checked={active}
                      onCheckedChange={(checked) =>
                        form.setValue("active", checked, {
                          shouldValidate: true,
                        })
                      }
                    />
                  </Field>
                ) : null}
              </FormSection>
            </FieldGroup>
          </form>
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setOpen(false)}
              disabled={isPending}
            >
              {tAll("common.cancel")}
            </Button>
            <Button
              type="button"
              onClick={form.handleSubmit(onSubmit)}
              disabled={isPending}
            >
              {isPending ? <Spinner /> : null}
              {mode === "create" ? t("submitCreate") : t("submitSave")}
            </Button>
          </DialogFooter>
        </DialogErrorBoundary>
      </DialogContent>
    </Dialog>
  );
}
