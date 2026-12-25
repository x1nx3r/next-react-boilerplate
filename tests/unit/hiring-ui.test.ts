import { describe, expect, it } from "vitest";
import {
  buildHiringHref,
  defaultPipelineRows,
  firstSearchParam,
  formatDateOnly,
  formatDateTime,
  formatMoney,
  humanizeStageKey,
  interviewDefaults,
  isFieldMasked,
  newClientRequestId,
  offerDefaults,
  parseBooleanFilter,
  parseHistoryParam,
  parseInterviewStatusFilter,
  parseOfferStatusFilter,
  parseProfileEntries,
  parseScorecardCriteria,
  parseVacancyStatusFilter,
  serializeHistoryParam,
  stageLabel,
  toDateTimeLocalValue,
  toIsoDateTime,
  vacancyFormDefaults,
} from "@/components/hiring/helpers";
import {
  buildConvertPayload,
  buildCreateOfferPayload,
  buildInterviewPayload,
  buildInterviewUpdatePayload,
  buildScorecardPayload,
  buildStageMovePayload,
  buildVacancyPayload,
  buildVacancyUpdatePayload,
  candidateProfileFormSchema,
  closeVacancyFormSchema,
  createOfferFormSchema,
  createOfferTemplateFormSchema,
  createVacancyActionSchema,
  moveStageActionSchema,
  resolveHiringActionError,
  scorecardFormSchemaFor,
  stageMoveFormSchemaFor,
  submitScorecardActionSchema,
  vacancyFormSchema,
} from "@/components/hiring/schemas";

const vacancy = {
  vacancyId: "v1",
  tenantId: "t1",
  companyId: "c1",
  title: "Engineer",
  positionId: "p1",
  orgUnitId: null,
  employmentTypeId: null,
  headcount: 2,
  description: "Build",
  requirements: "React",
  hiringManagerEmployeeId: "e1",
  pipelineConfig: [
    { key: "APPLIED", label: "Applied", allowSkip: false, terminal: false },
    { key: "HIRED", label: "Hired", allowSkip: true, terminal: true },
  ],
  scorecardConfig: [{ key: "tech", label: "Tech", weight: 60, maxScore: 5 }],
  status: "DRAFT",
  publishedAt: null,
  createdBy: "u1",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const interview = {
  interviewId: "i1",
  tenantId: "t1",
  applicationId: "a1",
  vacancyId: "v1",
  vacancyTitle: "Engineer",
  companyId: "c1",
  candidateId: "cand1",
  candidateName: "Candidate",
  scheduledAt: "2026-06-01T03:00:00.000Z",
  durationMinutes: 45,
  mode: "OFFLINE",
  locationOrUrl: "Room 1",
  status: "SCHEDULED",
  createdBy: "u1",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
  interviewerEmployeeIds: ["e1"],
};

describe("hiring UI helpers", () => {
  it("parses search filters safely with fallbacks", () => {
    expect(firstSearchParam(["a", "b"])).toBe("a");
    expect(firstSearchParam(" trimmed ")).toBe("trimmed");
    expect(firstSearchParam("")).toBeUndefined();
    expect(parseVacancyStatusFilter("OPEN")).toBe("OPEN");
    expect(parseVacancyStatusFilter("open")).toBeUndefined();
    expect(parseVacancyStatusFilter("BOGUS")).toBeUndefined();
    expect(parseInterviewStatusFilter("SCHEDULED")).toBe("SCHEDULED");
    expect(parseInterviewStatusFilter("bogus")).toBeUndefined();
    expect(parseOfferStatusFilter("ACCEPTED")).toBe("ACCEPTED");
    expect(parseOfferStatusFilter("nope")).toBeUndefined();
    expect(parseBooleanFilter("true")).toBe(true);
    expect(parseBooleanFilter("1")).toBe(true);
    expect(parseBooleanFilter("false")).toBe(false);
    expect(
      buildHiringHref("/hiring/vacancies", { status: "OPEN", q: undefined }),
    ).toBe("/hiring/vacancies?status=OPEN");
    expect(buildHiringHref("/hiring/offers")).toBe("/hiring/offers");
    expect(parseHistoryParam("a,b")).toEqual(["a", "b"]);
    expect(parseHistoryParam(undefined)).toEqual([]);
    expect(serializeHistoryParam(["a", "", "b"])).toBe("a,b");
  });

  it("formats dates, money and masked fields for both locales", () => {
    expect(formatDateTime(null, "en")).toBe("—");
    expect(formatDateTime("not-a-date", "en")).toBe("—");
    expect(
      formatDateTime("2026-06-01T03:00:00.000Z", "en", "Asia/Jakarta"),
    ).toContain("2026");
    expect(
      formatDateTime("2026-06-01T03:00:00.000Z", "en", "Invalid/Zone"),
    ).toContain("2026");
    expect(formatDateOnly("2026-06-01", "en")).toContain("2026");
    expect(formatDateOnly(null, "en")).toBe("—");
    expect(formatMoney("8500000", "id").replace(/\u00a0/g, " ")).toBe(
      "Rp 8.500.000",
    );
    expect(formatMoney("8500000.5", "en")).toContain("8,500,000.5");
    expect(formatMoney(null, "en")).toBe("—");
    expect(isFieldMasked(["offeredSalary"], "offeredSalary")).toBe(true);
    expect(isFieldMasked(undefined, "offeredSalary")).toBe(false);
  });

  it("humanizes stage keys and maps stage labels", () => {
    expect(humanizeStageKey("USER_REVIEW")).toBe("User Review");
    expect(humanizeStageKey("HIRED")).toBe("Hired");
    expect(defaultPipelineRows().map((row) => row.key)).toEqual([
      "APPLIED",
      "SCREENING",
      "INTERVIEW",
      "ASSESSMENT",
      "USER_REVIEW",
      "OFFER",
      "HIRED",
    ]);
    expect(
      stageLabel(
        [{ key: "APPLIED", label: "Applied", terminal: false }],
        "applied",
      ),
    ).toBe("Applied");
    expect(stageLabel([], "USER_REVIEW")).toBe("User Review");
  });

  it("parses scorecard criteria and candidate profile entries safely", () => {
    expect(
      parseScorecardCriteria([
        { key: "tech", label: "Tech", weight: 60, maxScore: 5 },
        { key: "bad", label: "Bad", weight: -1, maxScore: 5 },
        { key: "", label: "Empty", weight: 1, maxScore: 1 },
        null,
      ]),
    ).toEqual([{ key: "tech", label: "Tech", weight: 60, maxScore: 5 }]);
    expect(parseScorecardCriteria(null)).toEqual([]);
    expect(
      parseProfileEntries({
        education: "S1",
        age: 30,
        nested: { a: 1 },
        empty: null,
        __proto__: "nope",
      }),
    ).toEqual([
      { key: "education", value: "S1" },
      { key: "age", value: "30" },
      { key: "nested", value: '{"a":1}' },
      { key: "empty", value: "—" },
    ]);
    expect(parseProfileEntries(null)).toEqual([]);
    const long = "x".repeat(500);
    expect(parseProfileEntries({ bio: long })[0].value.endsWith("...")).toBe(
      true,
    );
  });

  it("converts datetime-local strings to ISO and back", () => {
    const iso = toIsoDateTime("2026-06-01T10:30");
    expect(iso).toMatch(/^2026-06-01T/);
    expect(toIsoDateTime("invalid")).toBe("invalid");
    const local = toDateTimeLocalValue("2026-06-01T03:00:00.000Z");
    expect(local).toMatch(/^2026-06-01T/);
    expect(toDateTimeLocalValue(null)).toBe("");
  });

  it("builds new and edit defaults without mutating the source view", () => {
    const create = vacancyFormDefaults(
      null,
      [{ id: "c1", code: "STC", name: "STC", timezone: "Asia/Jakarta" }],
      [{ key: "APPLIED", label: "Applied", terminal: false }],
    );
    expect(create.companyId).toBe("c1");
    expect(create.headcount).toBe(1);
    expect(create.pipelineStages).toEqual([
      {
        key: "APPLIED",
        label: "Applied",
        allowSkip: false,
        terminal: false,
      },
    ]);
    expect(create.scorecardCriteria).toEqual([]);
    const edit = vacancyFormDefaults(vacancy as never, [], []);
    expect(edit.companyId).toBe("c1");
    expect(edit.positionId).toBe("p1");
    expect(edit.orgUnitId).toBe("");
    expect(edit.pipelineStages).toHaveLength(2);
    expect(edit.scorecardCriteria[0].key).toBe("tech");
    const interviewDefaultsValue = interviewDefaults(interview as never);
    expect(interviewDefaultsValue.mode).toBe("OFFLINE");
    expect(interviewDefaultsValue.durationMinutes).toBe(45);
    expect(interviewDefaultsValue.interviewerEmployeeIds).toEqual(["e1"]);
    expect(interviewDefaults(null).mode).toBe("ONLINE");
    const offerDefaultsValue = offerDefaults({
      offeredSalary: "8500000.00",
      proposedStartDate: "2026-07-01",
      expiryDate: null,
      status: "READY_TO_SEND",
    } as never);
    expect(offerDefaultsValue.status).toBe("READY_TO_SEND");
    expect(offerDefaultsValue.expiryDate).toBe("");
    expect(newClientRequestId().length).toBeGreaterThan(4);
  });
});

describe("hiring UI form and action schemas", () => {
  const validForm = {
    companyId: "c1",
    title: "Engineer",
    positionId: "",
    orgUnitId: "",
    employmentTypeId: "",
    headcount: 2,
    description: "Build things",
    requirements: "",
    hiringManagerEmployeeId: "",
    pipelineStages: [
      { key: "applied", label: "Applied", allowSkip: false, terminal: false },
      { key: "HIRED", label: "Hired", allowSkip: false, terminal: true },
    ],
    scorecardCriteria: [
      { key: "tech", label: "Tech", weight: 60, maxScore: 5 },
    ],
  };

  it("validates vacancy forms, unique keys and terminal HIRED stage", () => {
    expect(vacancyFormSchema.safeParse(validForm).success).toBe(true);
    expect(
      vacancyFormSchema.safeParse({
        ...validForm,
        pipelineStages: [
          { key: "APPLIED", label: "A", allowSkip: false, terminal: false },
          { key: "APPLIED", label: "B", allowSkip: false, terminal: false },
        ],
      }).success,
    ).toBe(false);
    expect(
      vacancyFormSchema.safeParse({
        ...validForm,
        pipelineStages: [
          { key: "HIRED", label: "Hired", allowSkip: false, terminal: false },
        ],
      }).success,
    ).toBe(false);
    expect(
      vacancyFormSchema.safeParse({
        ...validForm,
        pipelineStages: [],
      }).success,
    ).toBe(false);
    expect(
      vacancyFormSchema.safeParse({
        ...validForm,
        scorecardCriteria: [
          { key: "bad key", label: "Bad", weight: 10, maxScore: 5 },
        ],
      }).success,
    ).toBe(false);
    expect(
      vacancyFormSchema.safeParse(validForm).success &&
        buildVacancyPayload(vacancyFormSchema.parse(validForm)).positionId,
    ).toBeNull();
  });

  it("requires reasons for adverse and terminal stage moves", () => {
    const schema = stageMoveFormSchemaFor([
      { key: "SCREENING", terminal: false },
      { key: "HIRED", terminal: true },
    ]);
    expect(
      schema.safeParse({ targetStage: "SCREENING", reason: "" }).success,
    ).toBe(true);
    expect(schema.safeParse({ targetStage: "HIRED", reason: "" }).success).toBe(
      false,
    );
    expect(
      schema.safeParse({ targetStage: "REJECTED", reason: "" }).success,
    ).toBe(false);
    expect(
      schema.safeParse({ targetStage: "REJECTED", reason: "not a fit" })
        .success,
    ).toBe(true);
    expect(closeVacancyFormSchema.safeParse({ reason: "" }).success).toBe(
      false,
    );
    expect(
      closeVacancyFormSchema.safeParse({
        reason: "filled",
        activeApplications: "REJECT",
      }).success,
    ).toBe(true);
    expect(
      moveStageActionSchema.safeParse({
        applicationId: "a1",
        targetStage: "SCREENING",
        reason: "",
        client_request_id: "req-1",
      }).success,
    ).toBe(true);
  });

  it("validates scorecard criteria scores and rejects unknown criteria", () => {
    const criteria = [{ key: "tech", label: "Tech", weight: 60, maxScore: 5 }];
    const schema = scorecardFormSchemaFor(criteria);
    expect(
      schema.safeParse({
        scores: [{ key: "tech", score: 4, comment: "" }],
        recommendation: "HIRE",
        notes: "",
      }).success,
    ).toBe(true);
    expect(
      schema.safeParse({
        scores: [{ key: "tech", score: 9, comment: "" }],
        recommendation: "HIRE",
        notes: "",
      }).success,
    ).toBe(false);
    expect(
      schema.safeParse({
        scores: [{ key: "other", score: 1, comment: "" }],
        recommendation: "HIRE",
        notes: "",
      }).success,
    ).toBe(false);
    expect(
      schema.safeParse({
        scores: [{ key: "tech", score: Number.NaN, comment: "" }],
        recommendation: "HIRE",
        notes: "",
      }).success,
    ).toBe(false);
  });

  it("validates offer money and template/profile schemas", () => {
    expect(
      createOfferFormSchema.safeParse({
        applicationId: "a1",
        templateId: "",
        offeredSalary: "8500000.25",
        proposedStartDate: "2026-07-01",
        expiryDate: "",
        status: "DRAFT",
      }).success,
    ).toBe(true);
    expect(
      createOfferFormSchema.safeParse({
        applicationId: "a1",
        templateId: "",
        offeredSalary: "8500000.125",
        proposedStartDate: "2026-07-01",
        expiryDate: "",
        status: "DRAFT",
      }).success,
    ).toBe(false);
    expect(
      createOfferFormSchema.safeParse({
        applicationId: "a1",
        templateId: "",
        offeredSalary: "-5",
        proposedStartDate: "2026-07-01",
        expiryDate: "",
        status: "DRAFT",
      }).success,
    ).toBe(false);
    expect(
      createOfferTemplateFormSchema.safeParse({
        name: "Default",
        bodyTemplate: "Hello {{candidate_name}}",
        active: true,
      }).success,
    ).toBe(true);
    expect(
      candidateProfileFormSchema.safeParse({
        fullName: "",
        phone: "",
      }).success,
    ).toBe(false);
    expect(
      candidateProfileFormSchema.safeParse({
        fullName: "Candidate",
        phone: "",
      }).success,
    ).toBe(true);
  });

  it("builds payloads matching the domain command contracts", () => {
    const payload = buildVacancyPayload({
      ...validForm,
      pipelineStages: validForm.pipelineStages as never,
      scorecardCriteria: validForm.scorecardCriteria,
    });
    expect(payload.positionId).toBeNull();
    expect(payload.requirements).toBeNull();
    expect(payload.pipelineConfig[0].key).toBe("APPLIED");
    expect(payload.scorecardConfig[0].key).toBe("tech");
    const updatePayload = buildVacancyUpdatePayload({
      title: "Engineer",
      positionId: "",
      orgUnitId: "o1",
      employmentTypeId: "",
      headcount: 1,
      description: "Build",
      requirements: " ",
      hiringManagerEmployeeId: "e1",
      pipelineStages: validForm.pipelineStages as never,
      scorecardCriteria: validForm.scorecardCriteria,
    });
    expect(updatePayload.orgUnitId).toBe("o1");
    expect(updatePayload.positionId).toBeNull();
    expect(updatePayload.requirements).toBeNull();
    expect(buildStageMovePayload("rejected", " no fit ")).toEqual({
      status: "REJECTED",
      reason: "no fit",
    });
    expect(buildStageMovePayload("SCREENING", " ")).toEqual({
      stage: "SCREENING",
    });
    const interviewPayload = buildInterviewPayload({
      applicationId: "a1",
      scheduledAt: "2026-06-01T10:30",
      durationMinutes: 60,
      mode: "ONLINE",
      locationOrUrl: "",
      interviewerEmployeeIds: ["e1"],
    });
    expect(interviewPayload.scheduledAt).toMatch(/T.*Z$/);
    expect("locationOrUrl" in interviewPayload).toBe(false);
    const updateInterviewPayload = buildInterviewUpdatePayload({
      scheduledAt: "2026-06-01T10:30",
      durationMinutes: 30,
      mode: "OFFLINE",
      locationOrUrl: " ",
      interviewerEmployeeIds: ["e1"],
    });
    expect(updateInterviewPayload.locationOrUrl).toBeNull();
    expect(
      buildScorecardPayload({
        scores: [
          { key: " tech ", score: 4, comment: "  strong " },
          { key: "comm", score: 3, comment: " " },
        ],
        recommendation: "HIRE",
        notes: " ",
      }),
    ).toEqual({
      scores: [
        { key: "tech", score: 4, comment: "strong" },
        { key: "comm", score: 3 },
      ],
      recommendation: "HIRE",
      notes: undefined,
    });
    expect(
      buildCreateOfferPayload({
        applicationId: "a1",
        templateId: "",
        offeredSalary: " ",
        proposedStartDate: "2026-07-01",
        expiryDate: "",
        status: "DRAFT",
      }),
    ).toEqual({
      applicationId: "a1",
      proposedStartDate: "2026-07-01",
      status: "DRAFT",
    });
    expect(
      buildConvertPayload({
        startDate: " ",
        employmentTypeId: "",
        orgUnitId: "o1",
        positionId: "",
      }),
    ).toEqual({ orgUnitId: "o1" });
  });

  it("keeps the action envelope requiring client_request_id", () => {
    const payload = {
      companyId: "c1",
      title: "Engineer",
      positionId: null,
      orgUnitId: null,
      employmentTypeId: null,
      headcount: 1,
      description: "Build",
      requirements: null,
      hiringManagerEmployeeId: null,
      pipelineConfig: [
        { key: "APPLIED", label: "Applied", allowSkip: false, terminal: false },
        { key: "HIRED", label: "Hired", allowSkip: false, terminal: true },
      ],
      scorecardConfig: [
        { key: "tech", label: "Tech", weight: 100, maxScore: 5 },
      ],
    };
    expect(createVacancyActionSchema.safeParse(payload).success).toBe(false);
    expect(
      createVacancyActionSchema.safeParse({
        ...payload,
        client_request_id: "req-1",
      }).success,
    ).toBe(true);
    expect(
      submitScorecardActionSchema.safeParse({
        interviewId: "i1",
        scores: [{ key: "tech", score: 4 }],
        recommendation: "HIRE",
      }).success,
    ).toBe(false);
    expect(
      submitScorecardActionSchema.safeParse({
        interviewId: "i1",
        scores: [{ key: "tech", score: 4 }],
        recommendation: "HIRE",
        client_request_id: "req-2",
      }).success,
    ).toBe(true);
  });

  it("maps action errors to translation keys", () => {
    expect(resolveHiringActionError("PIPELINE_CONFIG_INVALID")).toBe(
      "errors.PIPELINE_CONFIG_INVALID",
    );
    expect(resolveHiringActionError("errors.forbidden")).toBe(
      "errors.forbidden",
    );
    expect(resolveHiringActionError("UNKNOWN_CODE")).toBe("errors.unexpected");
    expect(resolveHiringActionError(undefined)).toBe("errors.unexpected");
  });
});
