import type { Prisma } from "../../src/generated/prisma/client";
import type { SeedContext } from "./context";
import type { TenantOrgData } from "./org-people";
import {
  addDays,
  dateAtUtc,
  dayOnly,
  insertBatches,
  seedChance,
  seedInt,
  seedPick,
  sid,
} from "./helpers";
import { seedWorkflowForEntity } from "./workflows";

const COMPETENCY_NAMES: Array<{
  code: string;
  name: string;
  category: string;
}> = [
  { code: "CUSTOMER_FOCUS", name: "Customer Focus", category: "CORE" },
  { code: "COLLABORATION", name: "Collaboration", category: "CORE" },
  { code: "OWNERSHIP", name: "Ownership", category: "CORE" },
  { code: "INTEGRITY", name: "Integrity", category: "CORE" },
  { code: "INNOVATION", name: "Innovation", category: "CORE" },
  { code: "COMMUNICATION", name: "Communication", category: "CORE" },
  {
    code: "PEOPLE_LEADERSHIP",
    name: "People Leadership",
    category: "LEADERSHIP",
  },
  {
    code: "STRATEGIC_THINKING",
    name: "Strategic Thinking",
    category: "LEADERSHIP",
  },
  { code: "DECISION_MAKING", name: "Decision Making", category: "LEADERSHIP" },
  { code: "COACHING", name: "Coaching", category: "LEADERSHIP" },
  {
    code: "ENGINEERING_QUALITY",
    name: "Engineering Quality",
    category: "TECHNICAL",
  },
  { code: "SYSTEM_DESIGN", name: "System Design", category: "TECHNICAL" },
  { code: "DATA_ANALYSIS", name: "Data Analysis", category: "TECHNICAL" },
  {
    code: "PRODUCT_DISCOVERY",
    name: "Product Discovery",
    category: "TECHNICAL",
  },
  {
    code: "FINANCIAL_ANALYSIS",
    name: "Financial Analysis",
    category: "TECHNICAL",
  },
];

const RATING_VALUES = [2, 2.5, 3, 3, 3.5, 4, 4, 4.5, 5];

function addReviewRatings(key: string) {
  const rating = seedPick(`${key}:rating`, RATING_VALUES);
  return {
    rating,
    weighted: Math.min(
      5,
      Math.max(
        1,
        Math.round(
          (rating + (seedChance(`${key}:bump`, 0.3) ? 0.25 : -0.15)) * 100,
        ) / 100,
      ),
    ),
  };
}

export async function seedPerformanceExt(
  ctx: SeedContext,
  org: Record<"STC" | "TCN" | "TCL", TenantOrgData>,
): Promise<void> {
  if (ctx.profile === "minimal") return;
  const anchor = dayOnly(ctx.anchor);
  const year = anchor.getUTCFullYear();

  for (const tenant of Object.values(ctx.tenants)) {
    const tenantOrg = org[tenant.code];
    const cycleCount = ctx.config.cycles[tenant.code];
    if (cycleCount <= 0) continue;
    const employees = tenantOrg.employees.filter(
      (e) => !["PREBOARDING", "TERMINATED", "ARCHIVED"].includes(e.status),
    );
    const positionIds = tenantOrg.positions.map((p) => p.id);
    const createdBy =
      tenantOrg.hrdUserId ?? tenantOrg.adminUserId ?? "seed-system";
    const managerUser =
      tenantOrg.employees.find((e) => e.email === "manager@example.com")
        ?.userId ??
      tenantOrg.hrdUserId ??
      employees[0]?.userId ??
      createdBy;

    // Competency frameworks
    const frameworkTemplates =
      tenant.code === "STC"
        ? [
            "SHINE Core",
            "Leadership Expectations",
            "Technical Competency Framework",
          ]
        : ["Core Competencies", "Leadership Expectations"];
    const frameworks: Array<{
      id: string;
      name: string;
      competencyIds: string[];
    }> = [];
    for (let fi = 0; fi < frameworkTemplates.length; fi += 1) {
      const name = frameworkTemplates[fi]!;
      const id = sid(`seed:competency-framework:${tenant.code}:${fi}`);
      await ctx.prisma.competencyFramework.upsert({
        where: { id },
        update: { name, status: "ACTIVE" },
        create: { id, tenantId: tenant.tenantId, name, status: "ACTIVE" },
      });
      const competencyIds: string[] = [];
      const pool =
        fi === 2
          ? COMPETENCY_NAMES.filter((c) => c.category === "TECHNICAL")
          : fi === 1
            ? COMPETENCY_NAMES.filter((c) => c.category === "LEADERSHIP")
            : COMPETENCY_NAMES.filter((c) => c.category === "CORE");
      for (const competency of pool) {
        const record = await ctx.prisma.competency.upsert({
          where: {
            frameworkId_code: { frameworkId: id, code: competency.code },
          },
          update: {
            name: competency.name,
            category: competency.category,
            description: `${competency.name} behavioural and technical expectations.`,
            levels: {
              1: "Awareness",
              2: "Basic application",
              3: "Independent application",
              4: "Advanced application",
              5: "Expert / coaches others",
            },
          },
          create: {
            id: sid(`seed:competency:${tenant.code}:${fi}:${competency.code}`),
            tenantId: tenant.tenantId,
            frameworkId: id,
            code: competency.code,
            name: competency.name,
            category: competency.category,
            description: `${competency.name} behavioural and technical expectations.`,
            levels: {
              1: "Awareness",
              2: "Basic application",
              3: "Independent application",
              4: "Advanced application",
              5: "Expert / coaches others",
            },
          },
        });
        competencyIds.push(record.id);
      }
      frameworks.push({ id, name, competencyIds });
    }

    // Mappings to positions
    const mappingRows: Prisma.CompetencyMappingCreateManyInput[] = [];
    for (let pi = 0; pi < positionIds.length; pi += 1) {
      const positionId = positionIds[pi]!;
      for (let fi = 0; fi < frameworks.length; fi += 1) {
        const framework = frameworks[fi]!;
        for (const competencyId of framework.competencyIds.slice(0, 3)) {
          mappingRows.push({
            id: sid(
              `seed:competency-mapping:${tenant.code}:${positionId}:${framework.id}:${competencyId}`,
            ),
            tenantId: tenant.tenantId,
            positionId,
            frameworkId: framework.id,
            competencyId,
            expectedLevel: seedInt(
              `mapping:${tenant.code}:${positionId}:${competencyId}`,
              2,
              4,
            ),
            required: true,
          });
        }
      }
    }
    await insertBatches(mappingRows, (batch) =>
      ctx.prisma.competencyMapping.createMany({
        data: batch,
        skipDuplicates: true,
      }),
    );

    // Cycles
    const cycleStatuses = [
      "CLOSED",
      "IN_PROGRESS",
      "CALIBRATION",
      "DRAFT",
    ] as const;
    const cycles: Array<{
      id: string;
      name: string;
      status: string;
      periodStart: Date;
      periodEnd: Date;
      enable360: boolean;
      enableCalibration: boolean;
    }> = [];
    const cycleRows: Prisma.PerformanceCycleCreateManyInput[] = [];
    for (let i = 0; i < cycleCount; i += 1) {
      const key = `cycle:${tenant.code}:${i}`;
      const status = cycleStatuses[i % cycleStatuses.length]!;
      const isAnnual = i === 0 || i === 3 || tenant.code !== "STC";
      let periodStart: Date;
      let periodEnd: Date;
      let name: string;
      if (i === 0) {
        periodStart = dateAtUtc(year - 1, 1, 1);
        periodEnd = dateAtUtc(year - 1, 12, 31);
        name = `${year - 1} Annual Performance Review`;
      } else if (i === 1) {
        periodStart = dateAtUtc(year, 1, 1);
        periodEnd = dateAtUtc(year, 12, 31);
        name = `${year} Annual Performance Review`;
      } else if (i === 2) {
        const quarterStartMonth = Math.floor(anchor.getUTCMonth() / 3) * 3 + 1;
        periodStart = dateAtUtc(year, quarterStartMonth, 1);
        periodEnd = new Date(Date.UTC(year, quarterStartMonth + 2, 0));
        name = `${year} Q${Math.floor(anchor.getUTCMonth() / 3) + 1} Performance Cycle`;
      } else {
        periodStart = dateAtUtc(year + 1, 1, 1);
        periodEnd = dateAtUtc(year + 1, 12, 31);
        name = `${year + 1} Annual Performance Review (Planning)`;
      }
      if (status === "DRAFT" && isAnnual)
        periodStart = dateAtUtc(year + 1, 1, 1);
      const publishedAt = status === "DRAFT" ? null : addDays(periodStart, -7);
      const closedAt = status === "CLOSED" ? addDays(periodEnd, 30) : null;
      const id = sid(`seed:${key}`);
      cycleRows.push({
        id,
        tenantId: tenant.tenantId,
        companyId: tenant.companyId,
        name,
        periodStart,
        periodEnd,
        frequency: "ANNUAL",
        weights: { kpi: 70, competency: 30 },
        ratingScale: 5,
        enable360: i % 2 === 0 || seedChance(`${key}:360`, 0.4),
        enableCalibration: status === "CALIBRATION" || status === "CLOSED",
        population: { employeeCount: employees.length, seeded: true },
        status: status as Prisma.PerformanceCycleCreateManyInput["status"],
        publishedAt,
        closedAt:
          closedAt && closedAt.getTime() <= anchor.getTime()
            ? closedAt
            : status === "CLOSED"
              ? anchor
              : null,
        createdAt: addDays(periodStart, -14),
        updatedAt: anchor,
      });
      cycles.push({
        id,
        name,
        status,
        periodStart,
        periodEnd,
        enable360: i % 2 === 0 || seedChance(`${key}:360`, 0.4),
        enableCalibration: status === "CALIBRATION" || status === "CLOSED",
      });
    }
    await insertBatches(cycleRows, (batch) =>
      ctx.prisma.performanceCycle.createMany({
        data: batch,
        skipDuplicates: true,
      }),
    );

    // Goals, goal versions, reviews
    const goalRows: Prisma.GoalCreateManyInput[] = [];
    const goalVersionRows: Prisma.GoalVersionCreateManyInput[] = [];
    const reviewRows: Prisma.PerformanceReviewCreateManyInput[] = [];
    const gapRows: Prisma.CompetencyGapCreateManyInput[] = [];
    const peerPool = employees;
    for (const cycle of cycles) {
      if (cycle.status === "DRAFT") continue;
      const goalEmployees = employees.filter((_e, idx) =>
        seedChance(
          `goal:${tenant.code}:${cycle.id}:${idx}`,
          cycle.status === "CLOSED" ? 0.72 : 0.55,
        ),
      );
      for (const employee of goalEmployees) {
        const goalsForEmployee = 2;
        for (let gi = 0; gi < goalsForEmployee; gi += 1) {
          const key = `goal:${tenant.code}:${cycle.id}:${employee.id}:${gi}`;
          const goalId = sid(`seed:${key}`);
          const weight = gi === 0 ? 60 : 40;
          const status = seedPick(`${key}:status`, [
            "ACTIVE",
            "ACTIVE",
            "DRAFT",
            "CHANGED",
            "CLOSED",
          ]);
          goalRows.push({
            id: goalId,
            tenantId: tenant.tenantId,
            cycleId: cycle.id,
            employeeId: employee.id,
            title:
              gi === 0
                ? seedPick(`${key}:title`, [
                    "Deliver quarterly roadmap milestones",
                    "Complete assigned project deliverables",
                    "Improve customer satisfaction score",
                    "Reduce incident response time",
                  ])
                : seedPick(`${key}:title2`, [
                    "Develop team capability",
                    "Automate manual reporting",
                    "Improve process compliance",
                    "Mentor junior team members",
                  ]),
            description: "Seeded goal for performance cycle demonstration.",
            unit: seedPick(`${key}:unit`, ["%", "IDR", "count", "days"]),
            weight,
            measurementMethod: seedPick(`${key}:method`, [
              "NUMERIC",
              "PERCENTAGE",
              "MILESTONE",
            ]),
            behavioralRef: {
              competencyCode: seedPick(`${key}:beh`, [
                "OWNERSHIP",
                "COLLABORATION",
                "INNOVATION",
              ]),
            },
            status: status as Prisma.GoalCreateManyInput["status"],
            createdAt: addDays(cycle.periodStart, -3),
            updatedAt: addDays(cycle.periodStart, 10),
          });
          goalVersionRows.push({
            id: sid(`seed:${key}:v1`),
            goalId,
            effectiveFrom: cycle.periodStart,
            targetValue: String(seedInt(`${key}:target`, 80, 120)),
            weight,
            reason: "Initial target set at cycle start",
            createdBy,
            createdAt: addDays(cycle.periodStart, -3),
            updatedAt: addDays(cycle.periodStart, -3),
          });
          if (status === "CHANGED" || seedChance(`${key}:v2`, 0.12)) {
            goalVersionRows.push({
              id: sid(`seed:${key}:v2`),
              goalId,
              effectiveFrom: addDays(cycle.periodStart, 45),
              targetValue: String(seedInt(`${key}:target2`, 85, 130)),
              weight,
              reason: "Adjusted target after mid-cycle review",
              createdBy,
              createdAt: addDays(cycle.periodStart, 45),
              updatedAt: addDays(cycle.periodStart, 45),
            });
          }
        }
        if (
          !seedChance(
            `review:${tenant.code}:${cycle.id}:${employee.id}:any`,
            0.82,
          )
        )
          continue;
        const reviewTypes =
          cycle.status === "CLOSED" || cycle.enable360
            ? (["SELF", "MANAGER", "PEER"] as const)
            : (["SELF", "MANAGER"] as const);
        for (const reviewType of reviewTypes) {
          const key = `review:${tenant.code}:${cycle.id}:${employee.id}:${reviewType}`;
          const reviewerEmployeeId =
            reviewType === "SELF"
              ? employee.id
              : reviewType === "MANAGER"
                ? (employees.find((e) =>
                    /Manager|Head|Director/.test(e.positionTitle ?? ""),
                  )?.id ?? employee.id)
                : (peerPool.filter((e) => e.id !== employee.id)[0]?.id ?? null);
          const status =
            cycle.status === "CLOSED"
              ? "FINAL"
              : cycle.status === "CALIBRATION"
                ? seedPick(`${key}:status`, [
                    "CALIBRATED",
                    "FINAL",
                    "SUBMITTED",
                  ])
                : seedPick(`${key}:status`, [
                    "DRAFT",
                    "SUBMITTED",
                    "SUBMITTED",
                    "IN_REVIEW",
                  ]);
          const ratings = addReviewRatings(key);
          const final = status === "FINAL";
          const submittedAt =
            status === "DRAFT" ? null : addDays(cycle.periodEnd, -10);
          reviewRows.push({
            id: sid(`seed:${key}`),
            tenantId: tenant.tenantId,
            cycleId: cycle.id,
            employeeId: employee.id,
            reviewType,
            reviewerEmployeeId,
            status: status as Prisma.PerformanceReviewCreateManyInput["status"],
            scores: {
              kpi: ratings.rating,
              competency: Math.max(
                1,
                ratings.rating - (seedChance(`${key}:delta`, 0.4) ? 0.25 : 0),
              ),
              goals: {
                "0": Math.min(5, ratings.rating + 0.25),
                "1": ratings.rating,
              },
            },
            comments:
              status === "DRAFT"
                ? null
                : seedPick(`${key}:comment`, [
                    "Consistent delivery and good collaboration across teams.",
                    "Meets expectations; focus next cycle on deeper technical ownership.",
                    "Strong impact on team delivery and stakeholder communication.",
                    "Needs more consistency on planning and documentation.",
                  ]),
            overallRating: submittedAt ? String(ratings.rating) : null,
            weightedScore: submittedAt ? String(ratings.weighted) : null,
            calibratedRating:
              final || status === "CALIBRATED" ? String(ratings.rating) : null,
            calibrationNotes:
              status === "CALIBRATED" || final
                ? seedPick(`${key}:cal`, [
                    "Calibrated to meet distribution guidance.",
                    "No adjustment after calibration panel.",
                    "Adjusted for cross-team impact evidence.",
                  ])
                : null,
            submittedAt,
            createdAt: addDays(cycle.periodStart, 15),
            updatedAt: submittedAt ?? addDays(cycle.periodStart, 15),
          });
        }
      }

      // Competency gaps for active cycle + closed cycle
      if (cycle.status === "IN_PROGRESS" || cycle.status === "CLOSED") {
        const framework = frameworks[0]!;
        const gapEmployees = employees.filter((_e, idx) =>
          seedChance(`gap:${tenant.code}:${cycle.id}:${idx}`, 0.35),
        );
        for (const employee of gapEmployees) {
          for (
            let gi = 0;
            gi < Math.min(3, framework.competencyIds.length);
            gi += 1
          ) {
            const key = `gap:${tenant.code}:${cycle.id}:${employee.id}:${gi}`;
            const expected = seedInt(`${key}:expected`, 3, 4);
            const current = Math.max(1, expected - seedInt(`${key}:gap`, 0, 2));
            gapRows.push({
              id: sid(`seed:${key}`),
              tenantId: tenant.tenantId,
              employeeId: employee.id,
              cycleId: cycle.id,
              competencyId: framework.competencyIds[gi]!,
              expectedLevel: expected,
              currentLevel: current,
              gap: expected - current,
              status:
                expected === current
                  ? "RESOLVED"
                  : seedPick(`${key}:status`, [
                      "OPEN",
                      "OPEN",
                      "ACKNOWLEDGED",
                      "RESOLVED",
                    ]),
              computedAt: addDays(cycle.periodStart, 20),
              context: { seeded: true, source: "assessment" },
              createdAt: addDays(cycle.periodStart, 20),
              updatedAt: addDays(cycle.periodStart, 21),
            });
          }
        }
      }
    }
    await insertBatches(goalRows, (batch) =>
      ctx.prisma.goal.createMany({ data: batch, skipDuplicates: true }),
    );
    await insertBatches(goalVersionRows, (batch) =>
      ctx.prisma.goalVersion.createMany({ data: batch, skipDuplicates: true }),
    );
    await insertBatches(reviewRows, (batch) =>
      ctx.prisma.performanceReview.createMany({
        data: batch,
        skipDuplicates: true,
      }),
    );
    await insertBatches(gapRows, (batch) =>
      ctx.prisma.competencyGap.createMany({
        data: batch,
        skipDuplicates: true,
      }),
    );

    // Development plans
    const cycleForPlans =
      cycles.find((c) => c.status === "IN_PROGRESS") ?? cycles[0];
    const planCount =
      tenant.code === "STC" ? 36 : tenant.code === "TCN" ? 10 : 5;
    const planStatuses = ["DRAFT", "ACTIVE", "COMPLETED", "CLOSED"] as const;
    const planRows: Prisma.DevelopmentPlanCreateManyInput[] = [];
    for (let i = 0; i < planCount && employees.length > 0; i += 1) {
      const employee = employees[(i * 13 + 4) % employees.length]!;
      if (!employee.userId) continue;
      const key = `development-plan:${tenant.code}:${i}`;
      const id = sid(`seed:${key}`);
      const status = planStatuses[(i * 3 + 1) % planStatuses.length]!;
      const workflowInstanceId =
        status === "DRAFT"
          ? null
          : await seedWorkflowForEntity(ctx, {
              tenant,
              type: "DEVELOPMENT_PLAN",
              entityType: "DevelopmentPlan",
              entityId: id,
              status: status === "CLOSED" ? "COMPLETED" : "APPROVED",
              requestedBy: employee.userId,
              approverUserId: managerUser,
              companyId: tenant.companyId,
              startedAt: addDays(anchor, -seedInt(`${key}:days`, 20, 150)),
              comment: "Seeded development plan",
            });
      planRows.push({
        id,
        tenantId: tenant.tenantId,
        employeeId: employee.id,
        cycleId: cycleForPlans?.id ?? null,
        items: [
          {
            title: "Complete advanced technical training",
            type: "TRAINING",
            status: status === "COMPLETED" ? "COMPLETED" : "IN_PROGRESS",
            dueDate: addDays(anchor, 45).toISOString().slice(0, 10),
          },
          {
            title: "Lead a cross-team initiative",
            type: "PROJECT",
            status: status === "COMPLETED" ? "COMPLETED" : "PLANNED",
            dueDate: addDays(anchor, 90).toISOString().slice(0, 10),
          },
          {
            title: "Monthly coaching with manager",
            type: "COACHING",
            status: "IN_PROGRESS",
            dueDate: addDays(anchor, 30).toISOString().slice(0, 10),
          },
        ],
        status,
        workflowInstanceId,
        approvedAt:
          status === "ACTIVE" || status === "COMPLETED" || status === "CLOSED"
            ? addDays(anchor, -10)
            : null,
        createdAt: addDays(anchor, -seedInt(`${key}:created`, 40, 160)),
        updatedAt: addDays(anchor, -5),
      });
    }
    await insertBatches(planRows, (batch) =>
      ctx.prisma.developmentPlan.createMany({
        data: batch,
        skipDuplicates: true,
      }),
    );

    // Career paths
    const careerCount = tenant.code === "STC" ? 12 : 4;
    const careerRows: Prisma.CareerPathCreateManyInput[] = [];
    for (let i = 0; i < careerCount && tenantOrg.positions.length > 0; i += 1) {
      const fromPosition = tenantOrg.positions[i % tenantOrg.positions.length]!;
      const next = tenantOrg.positions[(i + 2) % tenantOrg.positions.length]!;
      careerRows.push({
        id: sid(`seed:career-path:${tenant.code}:${i}`),
        tenantId: tenant.tenantId,
        fromPositionId: fromPosition.id,
        jobFamilyId: fromPosition.jobFamilyId ?? null,
        nextRoles: [
          {
            title: next.title,
            positionId: next.id,
            typicalYears: seedInt(`career:${tenant.code}:${i}:years`, 2, 5),
          },
        ],
        readinessCriteria: {
          performanceRatingMin: 3.5,
          competencyLevel: 4,
          tenureMonthsMin: 12,
          seeded: true,
        },
        active: true,
        createdAt: addDays(anchor, -200),
        updatedAt: addDays(anchor, -30),
      });
    }
    await insertBatches(careerRows, (batch) =>
      ctx.prisma.careerPath.createMany({ data: batch, skipDuplicates: true }),
    );

    // Talent reviews
    const talentStatuses = ["DRAFT", "FINALIZED"] as const;
    const talentRows: Prisma.TalentReviewCreateManyInput[] = [];
    const latestCycle = cycles.find((c) => c.status === "CLOSED") ?? cycles[0];
    for (let i = 0; i < Math.min(3, cycleCount); i += 1) {
      const placements = employees.slice(i * 2, i * 2 + 6).map((employee) => ({
        employeeId: employee.id,
        performance: seedPick(
          `talent:${tenant.code}:${i}:${employee.id}:perf`,
          ["HIGH", "MEDIUM", "LOW"],
        ),
        potential: seedPick(`talent:${tenant.code}:${i}:${employee.id}:pot`, [
          "HIGH",
          "MEDIUM",
          "LOW",
        ]),
      }));
      talentRows.push({
        id: sid(`seed:talent-review:${tenant.code}:${i}`),
        tenantId: tenant.tenantId,
        cycleId: latestCycle?.id ?? null,
        name: `${latestCycle?.name ?? `${year} Talent Review`} — Panel ${i + 1}`,
        status: talentStatuses[i % 2]!,
        placements,
        createdAt: addDays(anchor, -45),
        updatedAt: addDays(anchor, -20),
      });
    }
    await insertBatches(talentRows, (batch) =>
      ctx.prisma.talentReview.createMany({ data: batch, skipDuplicates: true }),
    );
    console.log(
      `[seed] ${tenant.code}: performance seeded (${cycles.length} cycles, ${reviewRows.length} reviews, ${goalRows.length} goals, ${gapRows.length} gaps)`,
    );
  }
}
