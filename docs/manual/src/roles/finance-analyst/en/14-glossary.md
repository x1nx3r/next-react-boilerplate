# Finance Analyst glossary {#finance-analyst-glossary}

Role-specific vocabulary for the Finance Analyst. Shared terms are in the
[shared glossary](#glossary); terms here refine how the Finance Analyst meets
them in this build.

::: glossary
Approved run :: A payroll run whose status is `APPROVED`. It is the only status on which the Finance Analyst can record finance sign-off.
Audit event :: An append-only record with actor, action, entity, before/after snapshots, request ID, IP address and sensitivity flag. Finance sign-off, payout and payslip-access actions write company-scoped audit events that the role can read in `/admin/audit` and the Audit events report; `EXPORT_REQUESTED` is written with `company_id = NULL` and is not visible to this role's company-scoped audit queries.
Company scope :: The `COMPANY` access scope bound to company `STC` for `finance@example.com`; it limits payroll, payslips, reports, exports and audit reads to that company.
Export artifact :: The CSV or HTML file produced by a `ReportExportJob`. It becomes downloadable only when the job is `DONE` and not past its expiry (default 24 hours).
Export job :: A `ReportExportJob` row created by `requestExportAction` with status `QUEUED`, then processed to `RUNNING`, `DONE` or `FAILED`.
Finance sign-off :: The control step recorded by `financeSignOffAction` on an approved run by an actor distinct from the run's creator, verifier, approver and finalizer. It sets `financeSignOffAt`/`financeSignOffBy` and increments the run version.
Masked field :: A report column or payslip amount the role cannot read. For the Finance Analyst only the Performance rating distribution `Rating` column is permission-masked (removed from `result.columns` and listed in the masking alert); salary amounts are visible because the role holds `hris.salary.view`.
Payout :: A payment attempt recorded by `recordPayoutAction` against a finalized run. A `SUCCEEDED` attempt marks the run and payslips `PAID`, stores a payment reference and enqueues `payroll.payment.recorded`.
Permission token :: A `hris.<module>.<action>` string checked by page guards and server actions. The Finance Analyst holds 12 of 100 tokens.
Private saved view :: A saved report filter combination visible only to its owner. The Finance Analyst can create, edit and delete private views but cannot share them.
Run version :: An optimistic-lock counter on a payroll run; finance sign-off and payout submit the expected version and fail with `CONFLICT_STATE` (`stale_version`) if another request changed the run.
Sensitive report :: A report definition flagged `sensitive: true` (or with `exportPermission: "hris.export"`). Exporting it requires `hris.export`; the Finance Analyst cannot export the four visible sensitive reports.
Separation of duties :: The rule that blocks one actor from performing conflicting payroll steps on the same run (`SEPARATION_OF_DUTIES_VIOLATION`) or acting on a run they created (`SELF_APPROVAL_FORBIDDEN`).
Signed download token :: A short-lived HMAC token (300 seconds) issued by `createExportDownloadTokenAction` for `/api/v1/files/<token>` so a ready export can be downloaded without the session cookie.
:::

See also the shared [Glossary](#glossary) and the
[Finance Analyst troubleshooting](#finance-analyst-troubleshooting) chapter.
