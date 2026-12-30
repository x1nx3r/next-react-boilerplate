"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Edit01Icon, PlusIcon } from "@x1nx3r/altics-react-icons";
import { useAction } from "next-safe-action/hooks";
import { useTranslations } from "next-intl";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { FormAlert } from "@/components/auth/form-alert";
import { FormSection } from "@/components/common/form-section";
import { DialogErrorBoundary } from "@/components/organization/dialog-error-boundary";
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
import {
  createSiteAction,
  updateSiteAction,
} from "@/lib/attendance/ui-actions";
import { SiteLocationPicker } from "./site-location-picker";
import {
  parseOptionalNumber,
  parseRequiredNumber,
  translateAttendanceFieldError,
} from "./helpers";
import {
  resolveAttendanceActionError,
  siteFormSchema,
  type SiteFormValues,
} from "./schemas";
import type { CompanyOption, SiteView } from "./types";

type Translate = (key: string) => string;

export function SiteDialog({
  mode,
  site,
  companies,
}: {
  mode: "create" | "edit";
  site?: SiteView;
  companies: CompanyOption[];
}) {
  const router = useRouter();
  const t = useTranslations("attendance.siteDialog");
  const tOrg = useTranslations("attendance");
  const tAll = useTranslations();
  const tValidation = useTranslations("validation");
  const [open, setOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const form = useForm<SiteFormValues>({
    resolver: zodResolver(siteFormSchema),
    defaultValues:
      mode === "edit" && site
        ? {
            companyId: site.companyId,
            name: site.name,
            address: site.address ?? "",
            timezone: site.timezone,
            latitude: site.latitude,
            longitude: site.longitude,
            radiusM: site.radiusM,
            active: site.active,
          }
        : {
            companyId: companies[0]?.id ?? "",
            name: "",
            address: "",
            timezone: "Asia/Jakarta",
            latitude: null,
            longitude: null,
            radiusM: 150,
            active: true,
          },
  });
  const companyId = useWatch({ control: form.control, name: "companyId" });
  const active = useWatch({ control: form.control, name: "active" });
  const latitude = useWatch({ control: form.control, name: "latitude" });
  const longitude = useWatch({ control: form.control, name: "longitude" });
  const radiusM = useWatch({ control: form.control, name: "radiusM" });
  const address = useWatch({ control: form.control, name: "address" });
  const fieldError = (message?: string) =>
    translateAttendanceFieldError(
      message,
      tValidation as unknown as Translate,
      tOrg as unknown as Translate,
    );
  const createHook = useAction(createSiteAction, {
    onSuccess: () => {
      toast.success(tOrg("messages.siteCreated"));
      form.reset();
      setOpen(false);
      router.refresh();
    },
    onError: ({ error }) =>
      setFormError(
        (tAll as unknown as Translate)(
          resolveAttendanceActionError(error.serverError),
        ),
      ),
  });
  const updateHook = useAction(updateSiteAction, {
    onSuccess: () => {
      toast.success(tOrg("messages.siteUpdated"));
      setOpen(false);
      router.refresh();
    },
    onError: ({ error }) =>
      setFormError(
        (tAll as unknown as Translate)(
          resolveAttendanceActionError(error.serverError),
        ),
      ),
  });
  const isPending =
    mode === "create" ? createHook.isPending : updateHook.isPending;
  function onSubmit(values: SiteFormValues) {
    setFormError(null);
    if (mode === "edit" && site) {
      updateHook.execute({ siteId: site.id, ...values });
      return;
    }
    createHook.execute(values);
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
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
        <DialogErrorBoundary fallbackMessage={tAll("errors.unexpected")}>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          <form onSubmit={form.handleSubmit(onSubmit)} noValidate>
            <FieldGroup className="gap-4">
              <FormAlert message={formError} />
              <FormSection
                title={t("sections.site")}
                contentClassName="grid gap-4 sm:grid-cols-2"
              >
                <Field data-invalid={!!form.formState.errors.companyId}>
                  <FieldLabel htmlFor={`site-${mode}-company`}>
                    {t("company")}
                  </FieldLabel>
                  <Select
                    value={companyId ?? ""}
                    onValueChange={(value) =>
                      form.setValue("companyId", value, {
                        shouldValidate: true,
                      })
                    }
                  >
                    <SelectTrigger
                      id={`site-${mode}-company`}
                      className="w-full"
                    >
                      <SelectValue placeholder={t("companyPlaceholder")} />
                    </SelectTrigger>
                    <SelectContent>
                      {companies.map((company) => (
                        <SelectItem key={company.id} value={company.id}>
                          {company.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FieldError>
                    {fieldError(form.formState.errors.companyId?.message)}
                  </FieldError>
                </Field>
                <Field data-invalid={!!form.formState.errors.name}>
                  <FieldLabel htmlFor={`site-${mode}-name`}>
                    {t("name")}
                  </FieldLabel>
                  <Input
                    id={`site-${mode}-name`}
                    aria-invalid={!!form.formState.errors.name}
                    {...form.register("name")}
                  />
                  <FieldError>
                    {fieldError(form.formState.errors.name?.message)}
                  </FieldError>
                </Field>
                <Field
                  data-invalid={!!form.formState.errors.address}
                  className="sm:col-span-2"
                >
                  <FieldLabel htmlFor={`site-${mode}-address`}>
                    {t("address")}
                  </FieldLabel>
                  <Input
                    id={`site-${mode}-address`}
                    aria-invalid={!!form.formState.errors.address}
                    {...form.register("address")}
                  />
                  <FieldError>
                    {fieldError(form.formState.errors.address?.message)}
                  </FieldError>
                </Field>
                {mode === "edit" ? (
                  <Field
                    orientation="horizontal"
                    data-invalid={!!form.formState.errors.active}
                    className="sm:col-span-2"
                  >
                    <FieldLabel htmlFor={`site-${mode}-active`}>
                      {t("active")}
                    </FieldLabel>
                    <Switch
                      id={`site-${mode}-active`}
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
              <FormSection title={t("sections.geofence")}>
                <Field>
                  <SiteLocationPicker
                    latitude={latitude}
                    longitude={longitude}
                    radiusM={radiusM}
                    shouldSuggestAddress={!address.trim()}
                    onPick={(pickedLat, pickedLon) => {
                      form.setValue("latitude", pickedLat, {
                        shouldValidate: true,
                        shouldDirty: true,
                      });
                      form.setValue("longitude", pickedLon, {
                        shouldValidate: true,
                        shouldDirty: true,
                      });
                    }}
                    onAddressPick={(pickedAddress) => {
                      if (!form.getValues("address").trim()) {
                        form.setValue("address", pickedAddress.slice(0, 500), {
                          shouldValidate: true,
                          shouldDirty: true,
                        });
                      }
                    }}
                  />
                </Field>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field data-invalid={!!form.formState.errors.timezone}>
                    <FieldLabel htmlFor={`site-${mode}-timezone`}>
                      {t("timezone")}
                    </FieldLabel>
                    <Input
                      id={`site-${mode}-timezone`}
                      aria-invalid={!!form.formState.errors.timezone}
                      {...form.register("timezone")}
                    />
                    <FieldError>
                      {fieldError(form.formState.errors.timezone?.message)}
                    </FieldError>
                  </Field>
                  <Field data-invalid={!!form.formState.errors.radiusM}>
                    <FieldLabel htmlFor={`site-${mode}-radius`}>
                      {t("radiusM")}
                    </FieldLabel>
                    <Input
                      id={`site-${mode}-radius`}
                      type="number"
                      min={1}
                      step={1}
                      aria-invalid={!!form.formState.errors.radiusM}
                      {...form.register("radiusM", {
                        setValueAs: parseRequiredNumber,
                      })}
                    />
                    <FieldError>
                      {fieldError(form.formState.errors.radiusM?.message)}
                    </FieldError>
                  </Field>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field data-invalid={!!form.formState.errors.latitude}>
                    <FieldLabel htmlFor={`site-${mode}-latitude`}>
                      {t("latitude")}
                    </FieldLabel>
                    <Input
                      id={`site-${mode}-latitude`}
                      type="number"
                      step="any"
                      aria-invalid={!!form.formState.errors.latitude}
                      {...form.register("latitude", {
                        setValueAs: parseOptionalNumber,
                      })}
                    />
                    <FieldError>
                      {fieldError(form.formState.errors.latitude?.message)}
                    </FieldError>
                  </Field>
                  <Field data-invalid={!!form.formState.errors.longitude}>
                    <FieldLabel htmlFor={`site-${mode}-longitude`}>
                      {t("longitude")}
                    </FieldLabel>
                    <Input
                      id={`site-${mode}-longitude`}
                      type="number"
                      step="any"
                      aria-invalid={!!form.formState.errors.longitude}
                      {...form.register("longitude", {
                        setValueAs: parseOptionalNumber,
                      })}
                    />
                    <FieldError>
                      {fieldError(form.formState.errors.longitude?.message)}
                    </FieldError>
                  </Field>
                </div>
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
