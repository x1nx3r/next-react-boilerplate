# Settings

The Settings area lives under `/settings` and requires a session. `/settings`
redirects to `/settings/password`; the layout renders one `PageHeader` and a
left navigation for Password, Appearance and Security.

## Profile — `/me/profile`

The profile page combines account details with the employee self-service
profile. `/settings/profile` redirects to `/me/profile`. The account form is
available to any signed-in user; the employee summary and self-service fields
appear when the user holds `hris.self.read`.

`updateProfileAction` (`src/lib/settings/actions.ts`) updates:

- name (2–120 characters)
- email (uniqueness checked; changing it clears `emailVerified` and tries to
  send a verification email; if SMTP is unavailable the update still succeeds
  and the link is logged)
- phone (optional)
- job title (optional)

Profile photos use `GET/POST /api/v1/employees/[employeeId]/photo`. A user may
upload or replace their own photo when they hold `hris.self.update` and `photo`
is enabled in `EMPLOYMENT.self_service_fields` (the default). HR may upload or
replace an employee photo with `hris.employee.update` and employee scope.
PNG and JPEG files are capped by `DOCUMENTS.max_upload_mb`, stored as
`PROFILE_PHOTO` documents, linked through `Person.photoDocumentId`, and audited.
The current photo is shown in `/me/profile`, `/people/[id]`, the sidebar account
menu and the personal dashboard card; previous photos are archived on replace.

There is no account-deletion danger zone in the HRIS settings area.

## Password — `/settings/password`

Uses Better Auth's `changePassword`:

- current password is required,
- new password is 8–128 characters,
- confirmation must match,
- other sessions are revoked.

On success the form resets and shows a toast.

## Appearance — `/settings/appearance`

- theme: light, dark or system
- color theme: Stripe-inspired default plus 37 OpenCode palettes (38 options)
- language: Bahasa Indonesia or English

Theme is stored in a `theme` cookie and applied by the root layout's inline
script before paint; the client provider updates the class and cookie. The
color theme is stored in a `color-theme` cookie; the root layout reads both
cookies and writes `data-color-theme` on `<html>`. Each palette has light and
dark blocks in `src/app/themes.css` generated from
`src/lib/theme/opencode-themes.json`:

```bash
npm run themes:generate
```

Do not edit `src/app/themes.css` or `src/lib/theme/theme-options.ts` by hand.
Language is stored in a `locale` cookie and the layout is revalidated.

## Security — `/settings/security`

Enables and disables TOTP two-factor authentication through Better Auth's
`twoFactor` plugin (6-digit, 30-second TOTP plus 10 backup codes):

1. Confirm the account password.
2. Receive a TOTP URI and backup codes.
3. Scan the QR code.
4. Enter a 6-digit code to finish.

Disabling also requires the password. The page refreshes after either action
so the status badge and session reflect the change. Two-factor challenge at
sign-in is handled at `/two-factor`.
