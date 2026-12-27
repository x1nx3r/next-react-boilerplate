import type { Prisma } from "../../src/generated/prisma/client";
import type { SeedContext } from "./context";
import type { TenantOrgData } from "./org-people";
import {
  addDays,
  dayOnly,
  insertBatches,
  seedChance,
  seedInt,
  seedPick,
  sid,
  syntheticName,
} from "./helpers";

const OFFER_TEMPLATE_HTML = `<!DOCTYPE html>
<html><body>
<h1>Offer of Employment</h1>
<p>Dear {{candidate_name}},</p>
<p>We are pleased to offer you the position of {{position_title}} at {{company_name}}.</p>
<p>Proposed start date: {{start_date}}<br/>Offered salary: {{salary}}</p>
<p>Please confirm your acceptance before {{expiry_date}}.</p>
</body></html>`;

const PIPELINE_STAGES = [
  "APPLIED",
  "SCREENING",
  "INTERVIEW",
  "ASSESSMENT",
  "USER_REVIEW",
  "OFFER",
  "HIRED",
] as const;

export async function seedHiringExt(
  ctx: SeedContext,
  org: Record<"STC" | "TCN" | "TCL", TenantOrgData>,
): Promise<void> {
  if (ctx.profile === "minimal") return;
  const anchor = dayOnly(ctx.anchor);
  for (const tenant of Object.values(ctx.tenants)) {
    const tenantOrg = org[tenant.code];
    const count = ctx.config.vacancyCount[tenant.code];
    const candidateCount = ctx.config.candidateCount[tenant.code];
    if (count <= 0 && candidateCount <= 0) continue;
    const createdBy =
      tenantOrg.hrdUserId ?? tenantOrg.adminUserId ?? "seed-system";
    const recruiter =
      tenantOrg.employees.find((e) =>
        /Recruit|Talent/.test(e.positionTitle ?? ""),
      )?.id ?? createdBy;
    const hiringManagers = tenantOrg.employees.filter((e) =>
      /Manager|Head|Director/.test(e.positionTitle ?? ""),
    );
    const managerPick = (key: string) =>
      (hiringManagers.length > 0
        ? seedPick(key, hiringManagers)
        : tenantOrg.employees[0]
      )?.id ?? null;
    const positions = tenantOrg.positions;
    const units = tenantOrg.units;
    const fullTimeId =
      tenantOrg.masters.get("EMPLOYMENT_TYPE:FULL_TIME") ?? null;
    const contractId =
      tenantOrg.masters.get("EMPLOYMENT_TYPE:CONTRACT") ?? null;

    // Offer templates
    const templateCount =
      tenant.code === "STC" ? 3 : tenant.code === "TCN" ? 2 : 1;
    const templateIds: string[] = [];
    for (let i = 0; i < templateCount; i += 1) {
      const id = sid(`seed:offer-template:${tenant.code}:${i}`);
      const name =
        i === 0
          ? "Standard Offer Letter"
          : i === 1
            ? "Contract Offer Letter"
            : "Executive Offer Letter";
      await ctx.prisma.offerTemplate.upsert({
        where: { id },
        update: { name, bodyTemplate: OFFER_TEMPLATE_HTML, active: true },
        create: {
          id,
          tenantId: tenant.tenantId,
          name,
          bodyTemplate: OFFER_TEMPLATE_HTML,
          active: true,
        },
      });
      templateIds.push(id);
    }

    // Vacancies
    const vacancyTitles = [
      "Software Engineer",
      "Senior Software Engineer",
      "Product Manager",
      "QA Engineer",
      "DevOps Engineer",
      "Finance Analyst",
      "Payroll Officer",
      "Recruiter",
      "Operations Supervisor",
      "Logistics Coordinator",
      "Sales Executive",
      "Account Manager",
      "HR Business Partner",
      "Legal Counsel",
      "Data Analyst",
      "Security Engineer",
    ];
    const vacancyStatuses = [
      "OPEN",
      "OPEN",
      "OPEN",
      "DRAFT",
      "ON_HOLD",
      "CLOSED",
      "ARCHIVED",
    ];
    const vacancies: Array<{
      id: string;
      title: string;
      status: string;
      companyId: string;
      orgUnitId: string | null;
    }> = [];
    const vacancyRows: Prisma.VacancyCreateManyInput[] = [];
    for (let i = 0; i < count; i += 1) {
      const key = `vacancy:${tenant.code}:${i}`;
      const status = seedPick(`${key}:status`, vacancyStatuses);
      const title = vacancyTitles[i % vacancyTitles.length]!;
      const position = positions[(i * 3) % Math.max(1, positions.length)];
      const unit = units[(i * 5) % Math.max(1, units.length)];
      const publishedAt =
        status === "DRAFT"
          ? null
          : addDays(anchor, -seedInt(`${key}:published`, 5, 120));
      const id = sid(`seed:${key}`);
      vacancyRows.push({
        id,
        tenantId: tenant.tenantId,
        companyId: tenant.companyId,
        title,
        positionId: position?.id ?? null,
        orgUnitId: unit?.id ?? null,
        employmentTypeId: i % 3 === 0 ? contractId : fullTimeId,
        headcount: seedInt(`${key}:headcount`, 1, 4),
        description: `We are hiring a ${title} to join the ${unit?.name ?? tenant.code} team. This role owns delivery, collaboration with stakeholders, and continuous improvement.`,
        requirements: `3+ years experience in a similar role, strong communication skills, and familiarity with ${tenant.code} operating standards.`,
        hiringManagerEmployeeId: managerPick(`${key}:hm`),
        pipelineConfig: PIPELINE_STAGES,
        scorecardConfig: {
          criteria: [
            { key: "technical", label: "Technical / role skills", weight: 40 },
            { key: "communication", label: "Communication", weight: 30 },
            { key: "culture", label: "Values and collaboration", weight: 30 },
          ],
          scale: { min: 1, max: 5 },
        },
        status: status as Prisma.VacancyCreateManyInput["status"],
        publishedAt,
        createdBy: recruiter,
        createdAt: addDays(publishedAt ?? anchor, -3),
        updatedAt: addDays(publishedAt ?? anchor, 2),
      });
      vacancies.push({
        id,
        title,
        status,
        companyId: tenant.companyId,
        orgUnitId: unit?.id ?? null,
      });
    }
    await insertBatches(vacancyRows, (batch) =>
      ctx.prisma.vacancy.createMany({ data: batch, skipDuplicates: true }),
    );

    // Candidate portal demo accounts (STC)
    const candidateUsers: Array<{
      candidateIndex: number;
      userId: string;
      email: string;
      name: string;
    }> = [];
    if (tenant.code === "STC") {
      for (const [index, email] of [
        [0, "candidate@example.com"],
        [1, "candidate2@example.com"],
      ] as const) {
        const nameInfo = syntheticName(`seed:candidate-portal:${index}`);
        const name = index === 0 ? "Candidate Demo" : nameInfo.fullName;
        const userId = sid(`seed:candidate-user:${tenant.code}:${index}`);
        await ctx.prisma.user.upsert({
          where: { email },
          update: {
            name,
            tenantId: tenant.tenantId,
            accountType: "CANDIDATE",
            status: "ACTIVE",
            emailVerified: true,
          },
          create: {
            id: userId,
            name,
            email,
            tenantId: tenant.tenantId,
            accountType: "CANDIDATE",
            status: "ACTIVE",
            emailVerified: true,
          },
        });
        const user = await ctx.prisma.user.findUniqueOrThrow({
          where: { email },
        });
        await ctx.prisma.account.upsert({
          where: { id: sid(`seed:candidate-account:${tenant.code}:${index}`) },
          update: { password: ctx.passwordHash },
          create: {
            id: sid(`seed:candidate-account:${tenant.code}:${index}`),
            userId: user.id,
            accountId: user.id,
            providerId: "credential",
            password: ctx.passwordHash,
          },
        });
        await ctx.prisma.identityLink.upsert({
          where: {
            tenantId_provider_externalSubject: {
              tenantId: tenant.tenantId,
              provider: "PASSWORD",
              externalSubject: user.id,
            },
          },
          update: { emailSnapshot: email, personId: null, employeeId: null },
          create: {
            id: sid(`seed:candidate-link:${tenant.code}:${index}`),
            userId: user.id,
            tenantId: tenant.tenantId,
            provider: "PASSWORD",
            externalSubject: user.id,
            emailSnapshot: email,
            personId: null,
            employeeId: null,
          },
        });
        candidateUsers.push({
          candidateIndex: index,
          userId: user.id,
          email,
          name,
        });
      }
    }

    // Candidates
    const candidates: Array<{
      id: string;
      email: string;
      fullName: string;
      linkedPersonId: string | null;
    }> = [];
    const candidateRows: Prisma.CandidateCreateManyInput[] = [];
    for (let i = 0; i < candidateCount; i += 1) {
      const key = `candidate:${tenant.code}:${i}`;
      const special = candidateUsers.find((u) => u.candidateIndex === i);
      const nameInfo = syntheticName(key);
      const fullName = special?.name ?? nameInfo.fullName;
      const email =
        special?.email ??
        `candidate.${tenant.code.toLowerCase()}.${i + 1}@example.com`;
      const profile = {
        skills: [
          seedPick(`${key}:s1`, [
            "TypeScript",
            "Java",
            "Python",
            "Go",
            "SQL",
            "Figma",
            "Payroll",
          ]),
          seedPick(`${key}:s2`, [
            "React",
            "Node.js",
            "PostgreSQL",
            "Communication",
            "Excel",
          ]),
        ],
        experienceYears: seedInt(`${key}:exp`, 1, 12),
        location: seedPick(`${key}:city`, [
          "Jakarta",
          "Bandung",
          "Surabaya",
          "Karawang",
          "Yogyakarta",
        ]),
        noticePeriodDays: seedPick(`${key}:notice`, [14, 30, 30, 60, 0]),
        expectedSalary: seedInt(`${key}:salary`, 7000000, 28000000),
        linkedin: `https://linkedin.example.com/in/${sid(`linkedin:${key}`).toLowerCase()}`,
      };
      const linkedPerson =
        i % 5 === 4
          ? (tenantOrg.employees[
              (i * 3) % Math.max(1, tenantOrg.employees.length)
            ]?.personId ?? null)
          : null;
      const id = sid(`seed:${key}`);
      candidateRows.push({
        id,
        tenantId: tenant.tenantId,
        email,
        phone: `08${String(seedInt(`${key}:phone`, 1000000000, 9999999999))}`,
        fullName,
        externalSubject: special?.userId ?? null,
        profile,
        cvDocumentId: null,
        linkedPersonId: linkedPerson,
        status: seedChance(`${key}:archived`, 0.08) ? "ARCHIVED" : "ACTIVE",
        createdAt: addDays(anchor, -seedInt(`${key}:created`, 10, 180)),
        updatedAt: addDays(anchor, -seedInt(`${key}:updated`, 1, 30)),
      });
      candidates.push({ id, email, fullName, linkedPersonId: linkedPerson });
    }
    await insertBatches(candidateRows, (batch) =>
      ctx.prisma.candidate.createMany({ data: batch, skipDuplicates: true }),
    );

    // Applications
    const applicationVacancyPool = vacancies;
    const applicationCount = Math.round(candidateCount * 1.8);
    let applications: Array<{
      id: string;
      vacancyId: string;
      candidateId: string;
      stage: string;
      status: string;
      candidateName: string;
    }> = [];
    const applicationRows: Prisma.ApplicationCreateManyInput[] = [];
    const generatedApplicationIds: string[] = [];
    const usedPairs = new Set<string>();
    const stageWeights = [
      ["APPLIED", 0.22],
      ["SCREENING", 0.2],
      ["INTERVIEW", 0.18],
      ["ASSESSMENT", 0.1],
      ["USER_REVIEW", 0.08],
      ["OFFER", 0.1],
      ["HIRED", 0.12],
    ] as const;
    const pickStage = (key: string) => {
      const roll = seedChance(key, 0.5)
        ? 0.5
        : seedChance(`${key}:r`, 0.3)
          ? 0.2
          : 0.8;
      let total = 0;
      for (const [stage, weight] of stageWeights) {
        total += weight;
        if (roll <= total) return stage;
      }
      return "APPLIED";
    };
    for (let i = 0; i < applicationCount && candidates.length > 0; i += 1) {
      const key = `application:${tenant.code}:${i}`;
      let candidate = candidates[i % candidates.length]!;
      let vacancy =
        applicationVacancyPool[(i * 7 + 3) % applicationVacancyPool.length]!;
      let pairFound = false;
      outer: for (let cOffset = 0; cOffset < candidates.length; cOffset += 1) {
        for (
          let vOffset = 0;
          vOffset < applicationVacancyPool.length;
          vOffset += 1
        ) {
          const candidateTry = candidates[(i + cOffset) % candidates.length]!;
          const vacancyTry =
            applicationVacancyPool[
              (i * 7 + 3 + vOffset) % applicationVacancyPool.length
            ]!;
          if (!usedPairs.has(`${candidateTry.id}:${vacancyTry.id}`)) {
            candidate = candidateTry;
            vacancy = vacancyTry;
            pairFound = true;
            break outer;
          }
        }
      }
      if (!pairFound) continue;
      usedPairs.add(`${candidate.id}:${vacancy.id}`);
      const stage = pickStage(`${key}:stage`);
      const status =
        stage === "HIRED"
          ? "HIRED"
          : seedChance(`${key}:rejected`, 0.2)
            ? "REJECTED"
            : seedChance(`${key}:withdrawn`, 0.06)
              ? "WITHDRAWN"
              : "IN_PROGRESS";
      const appliedAt = addDays(anchor, -seedInt(`${key}:applied`, 10, 150));
      const convertedEmployee =
        stage === "HIRED"
          ? tenantOrg.employees[
              (i * 11) % Math.max(1, tenantOrg.employees.length)
            ]
          : null;
      const id = sid(`seed:${key}`);
      generatedApplicationIds.push(id);
      applicationRows.push({
        id,
        tenantId: tenant.tenantId,
        vacancyId: vacancy.id,
        candidateId: candidate.id,
        currentStage: stage,
        status,
        source: seedPick(`${key}:source`, [
          "CAREER_PORTAL",
          "REFERRAL",
          "JOB_BOARD",
          "SOCIAL",
          "OTHER",
        ]),
        sourceDetail: seedPick(`${key}:detail`, [
          "LinkedIn",
          "Employee referral",
          "Company careers page",
          "Job fair",
        ]),
        snapshot: {
          candidateName: candidate.fullName,
          candidateEmail: candidate.email,
          vacancyTitle: vacancy.title,
          seeded: true,
        },
        convertedEmployeeId:
          status === "HIRED" && convertedEmployee ? convertedEmployee.id : null,
        appliedAt,
        createdAt: appliedAt,
        updatedAt: addDays(appliedAt, seedInt(`${key}:update`, 1, 25)),
      });
    }
    await insertBatches(applicationRows, (batch) =>
      ctx.prisma.application.createMany({ data: batch, skipDuplicates: true }),
    );
    const dbApplications = await ctx.prisma.application.findMany({
      where: { tenantId: tenant.tenantId, id: { in: generatedApplicationIds } },
      select: {
        id: true,
        vacancyId: true,
        candidateId: true,
        currentStage: true,
        status: true,
      },
    });
    const candidateById = new Map(candidates.map((c) => [c.id, c]));
    applications = dbApplications.map((app) => ({
      id: app.id,
      vacancyId: app.vacancyId,
      candidateId: app.candidateId,
      stage: app.currentStage,
      status: app.status,
      candidateName:
        candidateById.get(app.candidateId)?.fullName ?? "Candidate",
    }));

    // Interviews + interviewers + scorecards
    const interviewStatusPool = [
      "SCHEDULED",
      "COMPLETED",
      "COMPLETED",
      "NO_SHOW",
      "CANCELLED",
    ] as const;
    const interviews: Array<{
      id: string;
      applicationId: string;
      status: string;
      scheduledAt: Date;
    }> = [];
    const interviewRows: Prisma.InterviewCreateManyInput[] = [];
    const interviewerRows: Prisma.InterviewInterviewerCreateManyInput[] = [];
    const scorecardRows: Prisma.ScorecardCreateManyInput[] = [];
    const interviewCandidates = applications.filter((app) =>
      ["INTERVIEW", "ASSESSMENT", "USER_REVIEW", "OFFER", "HIRED"].includes(
        app.stage,
      ),
    );
    for (let i = 0; i < interviewCandidates.length; i += 1) {
      const app = interviewCandidates[i]!;
      const key = `interview:${tenant.code}:${i}`;
      const status = seedPick(`${key}:status`, interviewStatusPool);
      const scheduledAt =
        status === "SCHEDULED"
          ? addDays(anchor, seedInt(`${key}:when`, 5, 30))
          : addDays(anchor, -seedInt(`${key}:when`, 5, 90));
      const id = sid(`seed:${key}`);
      const durationMinutes = seedPick(`${key}:dur`, [30, 45, 60, 90]);
      const mode = i % 2 === 0 ? "ONLINE" : "OFFLINE";
      interviewRows.push({
        id,
        tenantId: tenant.tenantId,
        applicationId: app.id,
        scheduledAt,
        durationMinutes,
        mode,
        locationOrUrl:
          mode === "ONLINE"
            ? `https://meet.example.com/${sid(`meet:${key}`).slice(0, 10)}`
            : `Meeting Room ${seedInt(`${key}:room`, 1, 8)}`,
        status,
        createdBy: recruiter,
        createdAt: addDays(scheduledAt, -4),
        updatedAt: addDays(scheduledAt, status === "SCHEDULED" ? -1 : 1),
      });
      const interviewerCount = Math.min(
        2,
        Math.max(1, tenantOrg.employees.length),
      );
      const interviewerIds: string[] = [];
      for (let j = 0; j < interviewerCount; j += 1) {
        const emp =
          tenantOrg.employees[
            (i * 17 + j * 7 + 5) % Math.max(1, tenantOrg.employees.length)
          ];
        if (!emp) continue;
        interviewerIds.push(emp.id);
        interviewerRows.push({
          interviewId: id,
          employeeId: emp.id,
          createdAt: addDays(scheduledAt, -4),
          updatedAt: addDays(scheduledAt, -4),
        });
      }
      if (
        status === "COMPLETED" &&
        interviewerIds.length > 0 &&
        seedChance(`${key}:score`, 0.8)
      ) {
        const rec = seedPick(`${key}:rec`, ["HIRE", "HIRE", "NO_HIRE", "HOLD"]);
        const submitted = seedChance(`${key}:submitted`, 0.75);
        scorecardRows.push({
          id: sid(`seed:scorecard:${tenant.code}:${i}`),
          tenantId: tenant.tenantId,
          interviewId: id,
          interviewerEmployeeId: interviewerIds[0]!,
          scores: {
            technical: seedInt(`${key}:technical`, 2, 5),
            communication: seedInt(`${key}:comm`, 2, 5),
            culture: seedInt(`${key}:culture`, 2, 5),
          },
          recommendation:
            rec as Prisma.ScorecardCreateManyInput["recommendation"],
          notes: seedPick(`${key}:notes`, [
            "Strong fundamentals and clear communication.",
            "Good domain knowledge; needs follow-up on architecture.",
            "Promising candidate with relevant experience.",
            "Not a fit for the current role level.",
          ]),
          status: submitted ? "SUBMITTED" : "DRAFT",
          version: seedChance(`${key}:v2`, 0.15) ? 2 : 1,
          submittedAt: submitted ? addDays(scheduledAt, 1) : null,
          createdAt: addDays(scheduledAt, 1),
          updatedAt: addDays(scheduledAt, submitted ? 2 : 1),
        });
      }
      interviews.push({ id, applicationId: app.id, status, scheduledAt });
    }
    await insertBatches(interviewRows, (batch) =>
      ctx.prisma.interview.createMany({ data: batch, skipDuplicates: true }),
    );
    for (const row of interviewRows) {
      if (row.status !== "SCHEDULED" || !row.id) continue;
      await ctx.prisma.interview.updateMany({
        where: { id: row.id, status: "SCHEDULED" },
        data: {
          scheduledAt: row.scheduledAt,
          locationOrUrl: row.locationOrUrl,
        },
      });
    }
    if (interviewerRows.length > 0) {
      await insertBatches(
        [
          ...new Map(
            interviewerRows.map((r) => [`${r.interviewId}:${r.employeeId}`, r]),
          ).values(),
        ],
        (batch) =>
          ctx.prisma.interviewInterviewer.createMany({
            data: batch,
            skipDuplicates: true,
          }),
      );
    }
    await insertBatches(scorecardRows, (batch) =>
      ctx.prisma.scorecard.createMany({ data: batch, skipDuplicates: true }),
    );

    // Offers
    const offerStatuses = [
      "DRAFT",
      "READY_TO_SEND",
      "SENT",
      "SENT",
      "ACCEPTED",
      "ACCEPTED",
      "DECLINED",
      "EXPIRED",
    ] as const;
    const offerApplications = applications.filter((app) =>
      ["OFFER", "HIRED"].includes(app.stage),
    );
    const offerRows: Prisma.OfferCreateManyInput[] = [];
    for (let i = 0; i < offerApplications.length; i += 1) {
      const app = offerApplications[i]!;
      const key = `offer:${tenant.code}:${i}`;
      const status = seedPick(`${key}:status`, offerStatuses);
      const sentAt =
        status === "SENT"
          ? addDays(anchor, -seedInt(`${key}:sent`, 1, 4))
          : ["ACCEPTED", "DECLINED", "EXPIRED"].includes(status)
            ? addDays(anchor, -seedInt(`${key}:sent`, 10, 70))
            : null;
      const respondedAt =
        ["ACCEPTED", "DECLINED"].includes(status) && sentAt
          ? addDays(sentAt, seedInt(`${key}:respond`, 1, 7))
          : null;
      const proposedStartDate = addDays(
        sentAt ?? anchor,
        seedInt(`${key}:start`, 14, 60),
      );
      const salary = seedInt(`${key}:salary`, 7000000, 25000000);
      offerRows.push({
        id: sid(`seed:${key}`),
        tenantId: tenant.tenantId,
        applicationId: app.id,
        templateId: templateIds[i % templateIds.length] ?? null,
        fields: {
          candidateName: app.candidateName,
          positionTitle:
            vacancies.find((v) => v.id === app.vacancyId)?.title ?? "Open Role",
          companyName: tenant.code,
          startDate: proposedStartDate.toISOString().slice(0, 10),
          salary: `IDR ${salary.toLocaleString("en-US")}`,
          expiryDate: addDays(sentAt ?? anchor, 7)
            .toISOString()
            .slice(0, 10),
        },
        offeredSalary: String(salary),
        proposedStartDate,
        expiryDate: addDays(sentAt ?? anchor, 7),
        status,
        documentId: null,
        deliveryChannel: seedPick(`${key}:channel`, [
          "EMAIL",
          "PORTAL",
          "WHATSAPP",
        ]),
        sentAt,
        respondedAt,
        createdAt: addDays(sentAt ?? anchor, -2),
        updatedAt: respondedAt ?? sentAt ?? anchor,
      });
    }
    await insertBatches(offerRows, (batch) =>
      ctx.prisma.offer.createMany({ data: batch, skipDuplicates: true }),
    );
    for (const row of offerRows) {
      if (!row.id) continue;
      await ctx.prisma.offer.updateMany({
        where: { id: row.id },
        data: {
          status: row.status,
          sentAt: row.sentAt,
          expiryDate: row.expiryDate,
          proposedStartDate: row.proposedStartDate,
          respondedAt: row.respondedAt,
        },
      });
    }
    console.log(
      `[seed] ${tenant.code}: hiring seeded (${vacancyRows.length} vacancies, ${candidateRows.length} candidates, ${applicationRows.length} applications, ${interviewRows.length} interviews, ${offerRows.length} offers)`,
    );
  }
}

export function candidateDemoInfo(): Array<{ email: string; name: string }> {
  return [
    { email: "candidate@example.com", name: "Candidate Demo" },
    { email: "candidate2@example.com", name: "Candidate Two" },
  ];
}
