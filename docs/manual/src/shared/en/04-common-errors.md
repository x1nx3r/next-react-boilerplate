# Common errors {#common-errors}

## HTTP and page errors {#http-errors}

::: table {#http-errors-table caption="Common page-level errors and how to resolve them"}

| Symptom                         | Likely cause                                       | What to do                                                                               |
| ------------------------------- | -------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| Redirect to `/403`              | The page guard rejected the role or scope          | Check the role manual for the page; request the missing permission from an administrator |
| Redirect to `/login`            | No session or expired session                      | Sign in again with your demo account                                                     |
| Empty directory or list         | Scope does not cover the records                   | Confirm your scope (`OWN`, `DIRECT_REPORTS`, `COMPANY`, `TENANT`)                        |
| Report or export button missing | Missing `hris.report.view` or `hris.report.export` | Ask for the reporting permission                                                         |
| 404 page                        | Route does not exist for this build                | Check the base version on the cover and update the manual                                |

:::

## Form and validation errors {#form-and-validation}

- **Required field** — a mandatory field was left empty.
- **Invalid email** — enter an address such as `employee@example.com`.
- **Date out of range** — the date conflicts with the period, schedule or
  effective date rules shown next to the field.
- **Duplicate record** — a unique code or email already exists; search the
  list before creating a new record.

## Session and security errors {#session-and-security}

- **Password confirmation required** — sensitive settings ask you to confirm
  the password again before saving.
- **Rate limited** — repeated failed attempts are throttled; wait before
  retrying.
- **Account pending or suspended** — only active accounts hold a session.

## How to report an error {#how-to-report}

Note the page path, the role you signed in with, the base version on the cover
and the exact error text. Role slices record known limitations for their role
in their own `docs/manual/evidence/<role>.md`.
