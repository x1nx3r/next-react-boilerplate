# Logging in {#login}

## Before you start {#login-before}

- Open the application URL in a current browser. In local development the
  app listens on `http://localhost:3000`.
- Use one of the seeded demo accounts below. Every demo account uses the
  password `password`.
- Set the interface language to English (`EN`) or Bahasa Indonesia (`ID`) from
  the sidebar language switcher, or from **Settings → Appearance**.

## Demo accounts {#demo-accounts}

The seed creates one demo account per role. Role manuals use the matching
account for screenshots and walkthroughs.

::: table {#demo-accounts-table caption="Seeded demo accounts used by the role manuals"}

| Role             | Demo email                   | Account type     | Default scope  |
| ---------------- | ---------------------------- | ---------------- | -------------- |
| Platform Admin   | `platform@example.com`       | PLATFORM_ADMIN   | GROUP          |
| Tenant Admin     | `tenant.admin@example.com`   | TENANT_ADMIN     | TENANT         |
| HR Admin         | `hrd@example.com`            | HRD              | COMPANY        |
| Payroll Officer  | `payroll@example.com`        | PAYROLL          | COMPANY        |
| Recruiter        | `recruiter@example.com`      | RECRUITER        | COMPANY        |
| Hiring Manager   | `hiring.manager@example.com` | HIRING_MANAGER   | COMPANY        |
| Manager          | `manager@example.com`        | MANAGER          | DIRECT_REPORTS |
| Employee         | `employee@example.com`       | EMPLOYEE         | OWN            |
| Finance Analyst  | `finance@example.com`        | FINANCE          | COMPANY        |
| Attendance Admin | `attendance@example.com`     | ATTENDANCE_ADMIN | COMPANY        |
| Auditor          | `auditor@example.com`        | AUDITOR          | TENANT         |
| HR Head          | `hr.head@example.com`        | HRD              | COMPANY        |

:::

## Sign-in steps {#sign-in-steps}

1. Open `/login`.
2. Enter the demo email and the password `password`.
3. Select **Remember me** on a trusted device only.
4. Submit the form. If the account has two-factor authentication enabled, the
   app redirects to `/two-factor` for a one-time code.
5. On success the app redirects to `/dashboard`, or to the `next` page when the
   link that brought you here carried one.

## Signing out and session safety {#signing-out}

- Sign out from the account menu in the sidebar. Sessions expire server-side
  and a disabled or suspended account loses access immediately.
- Forgot the password? Use `/forgot-password`; the reset link is delivered
  through the configured mail transport.
- Never share a session cookie or leave a signed-in browser unattended on a
  shared workstation.

## Login troubleshooting {#login-troubleshooting}

- **Account pending or suspended** — the sign-in form explains that the
  account cannot create a session. Ask an administrator to activate it.
- **Two-factor prompt every time** — the authenticator code is required; there
  is no bypass for demo accounts that enabled two-factor authentication.
- **Language did not change** — the language is stored in the `locale` cookie;
  refresh the page after switching it.
