-- CreateEnum
CREATE TYPE "WfhQuotaPeriod" AS ENUM ('MONTHLY', 'WEEKLY');

-- CreateTable
CREATE TABLE "employee_wfh_policies" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "effective_from" DATE NOT NULL,
    "wfh_enabled" BOOLEAN,
    "quota_period" "WfhQuotaPeriod",
    "quota_days" INTEGER,
    "reason" TEXT NOT NULL,
    "created_by" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "employee_wfh_policies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "employee_leave_quota_overrides" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "employee_id" TEXT NOT NULL,
    "leave_type_id" TEXT NOT NULL,
    "period_year" INTEGER NOT NULL,
    "annual_quota" DECIMAL(9,2) NOT NULL,
    "reason" TEXT NOT NULL,
    "created_by" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "employee_leave_quota_overrides_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "employee_wfh_policies_employee_id_effective_from_key" ON "employee_wfh_policies"("employee_id", "effective_from");

-- CreateIndex
CREATE INDEX "employee_wfh_policies_tenant_id_employee_id_effective_from_idx" ON "employee_wfh_policies"("tenant_id", "employee_id", "effective_from");

-- CreateIndex
CREATE UNIQUE INDEX "employee_leave_quota_overrides_employee_id_leave_type_id_period_year_key" ON "employee_leave_quota_overrides"("employee_id", "leave_type_id", "period_year");

-- CreateIndex
CREATE INDEX "employee_leave_quota_overrides_tenant_id_employee_id_period_year_idx" ON "employee_leave_quota_overrides"("tenant_id", "employee_id", "period_year");

-- AddForeignKey
ALTER TABLE "employee_wfh_policies" ADD CONSTRAINT "employee_wfh_policies_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_wfh_policies" ADD CONSTRAINT "employee_wfh_policies_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_leave_quota_overrides" ADD CONSTRAINT "employee_leave_quota_overrides_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_leave_quota_overrides" ADD CONSTRAINT "employee_leave_quota_overrides_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "employee_leave_quota_overrides" ADD CONSTRAINT "employee_leave_quota_overrides_leave_type_id_fkey" FOREIGN KEY ("leave_type_id") REFERENCES "leave_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
