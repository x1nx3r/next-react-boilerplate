# Sample workflow {#sample-workflow}

## Step by step {#sample-workflow-steps}

1. Sign in with the demo account listed on the cover.
2. Open the dashboard from the **Home** sidebar group.
3. Review the personal summary cards and the upcoming items table.
4. Open **My profile** from the **Me** group to update self-service fields.

::: callout {type="tip" title="Keep figures honest"}
Every figure should show a real seeded screen. If the capture harness cannot
reach a page with the demo role, the page is not reachable for that role and
should not appear as a step in the role manual.
:::

## Numbered figure {#sample-figure}

The figure below shows the dashboard wireframe used for the sample build. It
is referenced by its explicit anchor, [the sample dashboard](#fig-sample-dashboard).

::: figure {#fig-sample-dashboard src="assets/sample-dashboard.png" alt="Dashboard wireframe with the STC HRIS sidebar, personal summary cards, upcoming items table and a demo environment notice" caption="Sample dashboard wireframe rendered from seeded demo data"}
:::

## Annotated panel {#sample-annotated}

Annotation manifests describe boxes, arrows and labels in image pixels. The
harness applies them to the captured image, producing an annotated variant
next to the original.

::: figure {#fig-sample-annotated src="assets/sample-annotated-panel.png" alt="My profile wireframe with a boxed profile card labelled 1 and an arrow labelled 2 pointing to the self-service fields section" caption="Sample annotated panel with a numbered box and an arrow label"}
:::

::: callout {type="warning" title="No real data"}
Never annotate or publish a screenshot that contains real employee names,
customer data, production payroll values or credentials. Use the seeded demo
accounts and reset the demo data if needed.
:::

## Reviewing the sample build {#sample-reviewing}

Run `make manual-build ROLE=sample-role` and check the cover, table of
contents page numbers, header, footer, figures, tables, callouts and glossary
against the checklist in `docs/manual/README.md`.
