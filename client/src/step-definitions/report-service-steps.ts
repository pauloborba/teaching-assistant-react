import { Before, Given, When, Then, DataTable, IWorld } from '@cucumber/cucumber';
import expect from 'expect';

type Row = Record<string, string>;

interface ReportReply {
  status: number;
  contentType?: string;
  body: unknown;
  startedAt: number;
  finishedAt: number;
  beforeState: string;
}

/** Test-only boundary between the client Cucumber runner and server fixtures. */
interface ServiceSession {
  addClass(id: string, rows?: Row[]): void;
  hasClass(id: string): boolean;
  setGrades(id: string, rows: Row[]): void;
  setConceptPoints(id: string, rows: Row[]): void;
  setGoalWeights(id: string, rows: Row[]): void;
  snapshot(): string;
  getReport(path: string): Promise<ReportReply>;
}

interface ReportServiceWorld extends IWorld {
  reportService?: ServiceSession;
  reportReply?: ReportReply;
}

function session(world: ReportServiceWorld): ServiceSession {
  if (!world.reportService) throw new Error('Missing report service test session');
  return world.reportService;
}

function reply(world: ReportServiceWorld): ReportReply {
  if (!world.reportReply) throw new Error('No report request has been sent');
  return world.reportReply;
}

function object(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value))
    throw new Error(`Expected a JSON object, received ${JSON.stringify(value)}`);
  return value as Record<string, unknown>;
}

function sortedBy(rows: unknown, key: string): Record<string, unknown>[] {
  if (!Array.isArray(rows)) throw new Error(`Expected a JSON array for ${key}`);
  return rows.map(object).sort((a, b) => String(a[key]).localeCompare(String(b[key])));
}

function numeric(value: string): number {
  if (value === undefined || value.trim() === '' || !Number.isFinite(Number(value)))
    throw new Error(`Invalid numeric expectation: ${value}`);
  return Number(value);
}

const numericFields = new Set([
  'semester', 'year', 'totalEnrolled', 'studentsAverage', 'approvedCount',
  'inFinalCount', 'approvedFinalCount', 'notApprovedCount', 'evaluatedStudentsCount',
  'failedByGradeCount', 'failedByAbsenceCount'
]);

Before({ tags: '@report-service' }, function (this: ReportServiceWorld) {
  // Load only for service scenarios. A static import would pull server source
  // into the React compiler (ES5/DOM target); Cucumber uses tsconfig.test.json.
  const { ReportServiceSession } = require('../../../server/src/__tests__/support/reportServiceSession') as {
    ReportServiceSession: new () => ServiceSession;
  };
  this.reportService = new ReportServiceSession();
});

Given('the report service has class {string} with the following enrollments:', function (this: ReportServiceWorld, id: string, table: DataTable) {
  session(this).addClass(id, table.hashes());
});

Given('the report service has an empty class {string}', function (this: ReportServiceWorld, id: string) {
  session(this).addClass(id);
});

Given('the report service has no class {string}', function (this: ReportServiceWorld, id: string) {
  expect(session(this).hasClass(id)).toBe(false);
});

Given('class {string} has these recorded learning goal grades for the report service:', function (this: ReportServiceWorld, id: string, table: DataTable) {
  session(this).setGrades(id, table.hashes());
});

Given('class {string} uses these concept points for the report service:', function (this: ReportServiceWorld, id: string, table: DataTable) {
  session(this).setConceptPoints(id, table.hashes());
});

Given('class {string} uses these goal weights for the report service:', function (this: ReportServiceWorld, id: string, table: DataTable) {
  session(this).setGoalWeights(id, table.hashes());
});

When('I request the report service with GET {string}', async function (this: ReportServiceWorld, path: string) {
  this.reportReply = await session(this).getReport(path);
});

Then('the report response status should be {int}', function (this: ReportServiceWorld, expectedStatus: number) {
  const response = reply(this);
  expect(response.status).toBe(expectedStatus);
  expect(response.contentType).toMatch(/^application\/json\b/i);
});

Then('the report response should include these fields:', function (this: ReportServiceWorld, table: DataTable) {
  const body = object(reply(this).body);
  for (const { field, value } of table.hashes()) {
    expect(body).toHaveProperty(field, numericFields.has(field) ? numeric(value) : value);
  }
});

Then('the report response should contain exactly these students:', function (this: ReportServiceWorld, table: DataTable) {
  const expected = table.hashes().map(row => ({
    studentId: row.studentId, name: row.name, finalGrade: numeric(row.finalGrade), status: row.status
  }));
  expect(sortedBy(object(reply(this).body).students, 'studentId')).toEqual(sortedBy(expected, 'studentId'));
});

Then('the report response should contain exactly these goal metrics:', function (this: ReportServiceWorld, table: DataTable) {
  const expected = table.hashes().map(row => ({
    goal: row.goal, averageGrade: numeric(row.averageGrade),
    gradeDistribution: { MANA: numeric(row.MANA), MPA: numeric(row.MPA), MA: numeric(row.MA) },
    evaluatedStudents: numeric(row.evaluatedStudents)
  }));
  expect(sortedBy(object(reply(this).body).evaluationPerformance, 'goal')).toEqual(sortedBy(expected, 'goal'));
});

Then('the report response should contain no performance metrics by goal', function (this: ReportServiceWorld) {
  expect(object(reply(this).body).evaluationPerformance).toEqual([]);
});

Then('generatedAt in the report response should be an ISO 8601 UTC timestamp within the request interval', function (this: ReportServiceWorld) {
  const response = reply(this);
  const timestamp = object(response.body).generatedAt;
  if (typeof timestamp !== 'string') throw new Error('generatedAt must be a JSON string');
  const parsed = new Date(timestamp);
  expect(Number.isFinite(parsed.getTime())).toBe(true);
  expect(parsed.toISOString()).toBe(timestamp);
  expect(parsed.getTime()).toBeGreaterThanOrEqual(response.startedAt);
  expect(parsed.getTime()).toBeLessThanOrEqual(response.finishedAt);
});

Then('the report response should be exactly the JSON error {string}', function (this: ReportServiceWorld, message: string) {
  expect(reply(this).body).toEqual({ error: message });
});

Then('the stored classes and enrollments should remain unchanged by the report request', function (this: ReportServiceWorld) {
  expect(session(this).snapshot()).toBe(reply(this).beforeState);
});
