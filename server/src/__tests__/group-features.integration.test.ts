import request from 'supertest';
import type { Express } from 'express';
import type { ReportData } from '../models/Report';
import type { ComparisonResponse } from '../models/Comparison';
import type { CorrelationResult } from '../models/BuildCorrelation';
import type { Grade } from '../models/Evaluation';
import { newTestApp } from './support/newTestApp';

// These are public input values and independently specified expected results.
// No production calculation or model mutation is used to prepare the data.
const GOALS = ['Requirements', 'Configuration Management', 'Project Management', 'Design', 'Tests', 'Refactoring'];
const METRICS = ['Média', 'Número de alunos aprovados', 'Número de alunos aprovados por nota',
  'Número de alunos reprovados por nota', 'Número de alunos reprovados por falta'];
const VARIABLES = ['Requirements', 'Design'];
const TOPIC = 'ESS';

type ImportedStudent = { name: string; cpf: string; email: string };
type Member = ImportedStudent & { grade: Grade };
function member(number: number, grade: Grade): Member {
  return {
    name: `Integration Student ${number}`,
    cpf: `900.000.000-${String(number).padStart(2, '0')}`,
    email: `integration${number}@example.test`,
    grade
  };
}

const CLASSES = [
  { id: 'ESS-2025-1', year: 2025, semester: 1, members: [member(1, 'MANA'), member(2, 'MANA')] },
  { id: 'ESS-2025-2', year: 2025, semester: 2, members: [member(3, 'MANA'), member(4, 'MPA'), member(5, 'MA')] },
  { id: 'ESS-2026-1', year: 2026, semester: 1, members: [member(6, 'MA'), member(7, 'MA')] }
];
const IDS = CLASSES.map(c => c.id);
const ALL_STUDENTS = CLASSES.flatMap(c => c.members.map(({ name, cpf, email }) => ({ name, cpf, email })));
const EMPTY_ID = 'ESS-2026-2';

type ApiReport = Omit<ReportData, 'generatedAt'> & { generatedAt: string };
type StableReport = Omit<ApiReport, 'generatedAt'>;
type ExpectedSummary = { average: number; approved: number; failed: number };
const INITIAL: ExpectedSummary[] = [
  { average: 0, approved: 0, failed: 2 },
  { average: 5.67, approved: 2, failed: 1 },
  { average: 10, approved: 2, failed: 0 }
];

function upload(app: Express, classId: string, students: ImportedStudent[]) {
  const csv = ['name,email,cpf', ...students.map(s => `${s.name},${s.email},${s.cpf}`)].join('\n');
  return request(app).post('/api/students/import')
    .field('classId', classId)
    .attach('file', Buffer.from(csv, 'utf8'), { filename: 'students.csv', contentType: 'text/csv' });
}

async function createClass(app: Express, year: number, semester: number, id: string) {
  const result = await request(app).post('/api/classes').send({ topic: TOPIC, year, semester }).expect(201);
  expect(result.body).toMatchObject({ id, topic: TOPIC, year, semester, enrollments: [] });
}

async function grade(app: Express, classId: string, student: ImportedStudent, goal: string, value: Grade) {
  await request(app).put(`/api/classes/${classId}/enrollments/${student.cpf}/evaluation`)
    .send({ goal, grade: value }).expect(200);
}

async function getReport(app: Express, id: string): Promise<StableReport> {
  const response = await request(app).get(`/api/classes/${id}/report`).expect(200).expect('Content-Type', /json/);
  const { generatedAt, ...report } = response.body as ApiReport;
  expect(Number.isFinite(Date.parse(generatedAt))).toBe(true);
  return report;
}

async function compare(app: Express, classIds = IDS): Promise<ComparisonResponse> {
  const result = await request(app).post('/api/classes/comparison')
    .send({ topic: TOPIC, classIds, metrics: METRICS }).expect(200).expect('Content-Type', /json/);
  return result.body;
}

async function correlate(app: Express, classIds = IDS): Promise<CorrelationResult[]> {
  const result = await request(app).post('/api/classes/correlation')
    .send({ classIds, variables: VARIABLES }).expect(200).expect('Content-Type', /json/);
  return result.body;
}

async function state(app: Express) {
  const students = await request(app).get('/api/students').expect(200);
  const classes = await request(app).get('/api/classes').expect(200);
  return { students: students.body, classes: classes.body };
}

async function analytics(app: Express) {
  const reports: StableReport[] = [];
  for (const id of IDS) reports.push(await getReport(app, id));
  return { reports, comparison: await compare(app), correlation: await correlate(app) };
}

function expectSummaries(reports: StableReport[], expected: ExpectedSummary[]) {
  expect(reports).toHaveLength(CLASSES.length);
  reports.forEach((report, i) => {
    const { average, approved, failed } = expected[i];
    expect(report).toMatchObject({
      classId: IDS[i], topic: TOPIC, totalEnrolled: CLASSES[i].members.length,
      evaluatedStudentsCount: CLASSES[i].members.length, studentsAverage: average,
      approvedCount: approved, inFinalCount: 0, approvedFinalCount: 0,
      notApprovedCount: failed, failedByGradeCount: failed, failedByAbsenceCount: 0
    });
  });
}

function expectComparison(result: ComparisonResponse, reports: StableReport[]) {
  // The comparison must agree with the independently checked individual reports.
  expect(result).toEqual({
    topic: TOPIC, warnings: [], metrics: {
      'Média': Object.fromEntries(reports.map(r => [r.classId, r.studentsAverage])),
      'Número de alunos aprovados': Object.fromEntries(reports.map(r => [r.classId, r.approvedCount])),
      'Número de alunos aprovados por nota': Object.fromEntries(reports.map(r => [r.classId, r.approvedFinalCount])),
      'Número de alunos reprovados por nota': Object.fromEntries(reports.map(r => [r.classId, r.failedByGradeCount])),
      'Número de alunos reprovados por falta': Object.fromEntries(reports.map(r => [r.classId, r.failedByAbsenceCount]))
    }
  });
}

function expectCorrelation(results: CorrelationResult[], value: number, interpretation: string) {
  expect(results).toHaveLength(1);
  expect(results[0]).toMatchObject({
    firstVariable: 'Requirements', firstVariableLabel: 'Requirements',
    secondVariable: 'Design', secondVariableLabel: 'Design', dataPoints: 3, interpretation
  });
  expect(results[0].value).toBeCloseTo(value, 10);
}

// Real multipart CSV imports, class creation and grading via HTTP only.
async function seed(app: Express) {
  for (const c of CLASSES) {
    await createClass(app, c.year, c.semester, c.id);
    const result = await upload(app, c.id, c.members).expect(200).expect('Content-Type', /json/);
    expect(result.body).toMatchObject({ imported: c.members.length, duplicated: 0, enrolled: c.members.length });
    const enrollments = await request(app).get(`/api/classes/${c.id}/enrollments`).expect(200);
    expect(enrollments.body).toEqual(c.members.map(({ name, cpf, email }) => ({
      student: { name, cpf, email }, evaluations: [], averageBeforeFinalExam: null,
      averageAfterFinalExam: null, failedByAbsence: false
    })));
    for (const student of c.members) {
      for (const goal of GOALS) await grade(app, c.id, student, goal, student.grade);
    }
  }
  expect((await request(app).get('/api/students').expect(200)).body).toEqual(ALL_STUDENTS);
}

describe('Integration of spreadsheet import, report, comparison and correlation', () => {
  let app: Express;

  beforeEach(async () => {
    app = newTestApp();
    await seed(app);
  }, 15000);

  test('imported and evaluated students produce consistent statistics in all four features', async () => {
    const before = await state(app);
    const { reports, comparison, correlation } = await analytics(app);
    expectSummaries(reports, INITIAL);

    const studentResults = [
      [{ finalGrade: 0, status: 'FAILED' }, { finalGrade: 0, status: 'FAILED' }],
      [{ finalGrade: 0, status: 'FAILED' }, { finalGrade: 7, status: 'APPROVED' }, { finalGrade: 10, status: 'APPROVED' }],
      [{ finalGrade: 10, status: 'APPROVED' }, { finalGrade: 10, status: 'APPROVED' }]
    ];
    const distributions = [{ MANA: 2, MPA: 0, MA: 0 }, { MANA: 1, MPA: 1, MA: 1 }, { MANA: 0, MPA: 0, MA: 2 }];
    reports.forEach((report, i) => {
      expect(report.students).toEqual(CLASSES[i].members.map((student, j) => ({
        studentId: student.cpf.replace(/[.-]/g, ''), name: student.name, ...studentResults[i][j]
      })));
      expect(report.evaluationPerformance).toEqual(GOALS.map(goal => ({
        goal, averageGrade: INITIAL[i].average, gradeDistribution: distributions[i],
        evaluatedStudents: CLASSES[i].members.length
      })));
    });
    expectComparison(comparison, reports);
    // Correlation uses ordinal scores MANA=1, MPA=2, MA=3, not report points 0/7/10.
    // The per-class scores for both variables are [1, 2, 3], giving r=+1.
    expectCorrelation(correlation, 1, 'Strong positive correlation');
    expect(await state(app)).toEqual(before);
  });

  test('editing existing evaluations updates reports, comparison and correlation without changing imported identities', async () => {
    const before = await analytics(app);
    expectSummaries(before.reports, INITIAL);
    expectComparison(before.comparison, before.reports);
    expectCorrelation(before.correlation, 1, 'Strong positive correlation');

    // Reverse Design's scores across the outer classes: [3, 2, 1].
    for (const student of CLASSES[0].members) await grade(app, IDS[0], student, 'Design', 'MA');
    for (const student of CLASSES[2].members) await grade(app, IDS[2], student, 'Design', 'MANA');
    const after = await analytics(app);
    expectSummaries(after.reports, [
      { average: 1.67, approved: 0, failed: 2 }, INITIAL[1], { average: 8.33, approved: 2, failed: 0 }
    ]);
    expect(after.reports[1]).toEqual(before.reports[1]);
    for (const [i, finalGrade, averageGrade, distribution] of [
      [0, 1.67, 10, { MANA: 0, MPA: 0, MA: 2 }],
      [2, 8.33, 0, { MANA: 2, MPA: 0, MA: 0 }]
    ] as const) {
      expect(after.reports[i].students).toEqual(before.reports[i].students.map(s => ({ ...s, finalGrade })));
      expect(after.reports[i].evaluationPerformance).toEqual(before.reports[i].evaluationPerformance.map(g =>
        g.goal === 'Design' ? { ...g, averageGrade, gradeDistribution: distribution } : g
      ));
    }
    expectComparison(after.comparison, after.reports);
    expectCorrelation(after.correlation, -1, 'Strong negative correlation');
    expect((await request(app).get('/api/students').expect(200)).body).toEqual(ALL_STUDENTS);
  });

  test('duplicate and invalid spreadsheet imports leave existing enrollments and all analytics unchanged', async () => {
    const beforeState = await state(app);
    const before = await analytics(app);
    const duplicate = await upload(app, IDS[1], CLASSES[1].members.map(s => ({
      ...s, name: `Changed ${s.name}`, email: 'changed@example.test'
    }))).expect(200);
    expect(duplicate.body).toMatchObject({ imported: 0, duplicated: 3, enrolled: 0 });
    expect(await state(app)).toEqual(beforeState);

    // A valid first row must not be committed when a later row is invalid.
    const invalid = await upload(app, IDS[1], [member(8, 'MA'), { ...member(9, 'MA'), email: 'invalid-email' }]).expect(400);
    expect(invalid.body).toMatchObject({ error: 'DADOS_INVALIDOS', row: 3 });
    expect(await state(app)).toEqual(beforeState);
    expect(await analytics(app)).toEqual(before);
  });

  test('an imported but ungraded class follows the distinct no-data contracts of the analytics features', async () => {
    const before = await analytics(app);
    await createClass(app, 2026, 2, EMPTY_ID);
    const result = await upload(app, EMPTY_ID, [member(8, 'MA')]).expect(200);
    expect(result.body).toMatchObject({ imported: 1, duplicated: 0, enrolled: 1 });
    const enrollments = await request(app).get(`/api/classes/${EMPTY_ID}/enrollments`).expect(200);
    expect(enrollments.body).toHaveLength(1);
    expect(enrollments.body[0]).toMatchObject({ student: { cpf: '900.000.000-08' }, evaluations: [], averageBeforeFinalExam: null, averageAfterFinalExam: null });
    await request(app).get(`/api/classes/${EMPTY_ID}/report`).expect(400).expect('Content-Type', /json/)
      .expect({ error: 'Relatório de desempenho indisponível para turmas sem notas registradas' });
    const selected = [...IDS, EMPTY_ID];
    const comparison = await compare(app, selected);
    expect(comparison).toEqual({
      topic: TOPIC,
      warnings: [`A turma "${EMPTY_ID}" não possui dados cadastradas`],
      metrics: Object.fromEntries(METRICS.map(metric => [metric, { ...before.comparison.metrics[metric], [EMPTY_ID]: 'N/A' }]))
    });
    // Correlation excludes the ungraded class, rather than treating it as zero.
    expect(await correlate(app, selected)).toEqual(before.correlation);
    expect(await correlate(app, [IDS[0], EMPTY_ID])).toEqual([]);
    expect(await analytics(app)).toEqual(before);
  });
});
