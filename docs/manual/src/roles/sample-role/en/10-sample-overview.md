# Sample role at a glance {#sample-overview}

The Sample Role exists so role manual authors can see a complete, buildable
manual before they write one for a real role. It follows the shared structure
and adds the minimum role-specific chapters.

## What this sample demonstrates {#sample-what-it-demonstrates}

- A published `role.json` with localized title, summary and audience.
- Two role chapters with headings that feed the table of contents and the PDF
  bookmarks.
- A numbered table, two numbered figures with captions and alt text, callouts,
  internal links and a role-specific glossary section.
- Shared chapters linked from role text, for example
  [Logging in](#login) and the shared [Glossary](#glossary).

::: callout {type="note" title="Copied by role slices"}
Copy the chapter layout and the directive syntax from this role, not its
content. Role slices own only their own directory, their `dist/<role>/`
outputs and `docs/manual/evidence/<role>.md`.
:::

## Demo account and scope {#sample-demo-account}

The sample reuses the seeded Employee account `employee@example.com` with the
`HRIS-ROLE-008` role and an `OWN` access scope. Every example value in this
manual is seeded demo data.

::: table {#sample-capabilities-table caption="Sample capabilities and their visible behaviour"}

| Area        | Page           | What the sample role sees                  |
| ----------- | -------------- | ------------------------------------------ |
| Dashboard   | `/dashboard`   | Personal summary and upcoming items        |
| My profile  | `/me/profile`  | Own profile with HR-owned fields read-only |
| My leave    | `/me/leave`    | Own leave requests and balances            |
| My payslips | `/me/payslips` | Own payslip history                        |

:::

## How the figures are wired {#sample-how-figures-are-wired}

The figures in the next chapter are committed PNG assets so the sample PDF
builds without a running application. A real role slice captures screenshots
with the harness and references them with `shot:<role>/<locale>/<viewport>/<name>`;
see [Screenshot and annotation conventions](#screenshot-conventions) and
[the sample workflow](#sample-workflow).
