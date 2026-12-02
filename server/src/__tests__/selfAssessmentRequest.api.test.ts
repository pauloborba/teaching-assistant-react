import request from 'supertest';
import { Express } from 'express';
import { createApp } from '../app';
import { StudentSet } from '../models/StudentSet';
import { Classes } from '../models/Classes';
import { EVALUATION_GOALS } from '../models/Evaluation';
import { InMemoryOnlyRepository } from '../persistence/AppStateRepository';
import { SettableClock } from '../services/Clock';
import { RecordingMailer } from '../services/Mailer';
import { newTestApp } from './support/newTestApp';

/**
 * Service tests (not acceptance) of the endpoints of the self-assessment
 * request feature: status codes, error messages, the JSON the client relies
 * on, the emails sent, and the routes that exist only for the acceptance tests.
 */

const ian = { name: 'Ian Monteiro', cpf: '111.444.777-35', email: 'ian@cin.ufpe.br' };
const henrique = { name: 'Henrique Xavier', cpf: '123.456.789-01', email: 'henrique@cin.ufpe.br' };
const CLASS_PATH = '/api/classes/ESS-2026-2';
const REQUEST_PATH = `${CLASS_PATH}/self-assessment-request`;
const REMINDERS_PATH = `${CLASS_PATH}/self-assessment-reminders`;
const STATUS_PATH = `${CLASS_PATH}/self-assessment-status`;
const ALL_GOALS = Object.fromEntries(EVALUATION_GOALS.map(goal => [goal, 'MA']));

let app: Express;
let clock: SettableClock;
let mailer: RecordingMailer;

/** A fresh application on 2026-10-08, with ESS (2026/2), Ian (self-assessment completed) and Henrique (none). */
async function setUp(enableTestRoutes = false) {
  clock = new SettableClock({ today: () => '2026-10-08' });
  mailer = new RecordingMailer();
  app = createApp({
    students: new StudentSet(),
    classes: new Classes(),
    repository: new InMemoryOnlyRepository(),
    clock,
    mailer,
    testClock: enableTestRoutes ? clock : undefined,
    testMailer: enableTestRoutes ? mailer : undefined
  });
  await request(app).post('/api/classes').send({ topic: 'ESS', semester: 2, year: 2026 }).expect(201);
  for (const student of [ian, henrique]) {
    await request(app).post('/api/students').send(student).expect(201);
    await request(app).post(`${CLASS_PATH}/enroll`).send({ studentCPF: student.cpf }).expect(201);
  }
  await request(app).put(`${CLASS_PATH}/enrollments/${ian.cpf}/self-assessment`).send({ grades: ALL_GOALS }).expect(200);
}

describe('POST self-assessment-request', () => {
  beforeEach(() => setUp());

  test('stores the request, sent today, and emails only the students with pending self-assessment', async () => {
    const response = await request(app).post(REQUEST_PATH).send({ deadline: '2026-10-20' }).expect(201);
    expect(response.body).toEqual({ deadline: '2026-10-20', sentDate: '2026-10-08', notifiedStudents: 1 });
    expect(mailer.sent().map(e => [e.to, e.subject])).toEqual([['henrique@cin.ufpe.br', 'Self-assessment request']]);
    const classes = await request(app).get('/api/classes').expect(200);
    expect(classes.body[0].selfAssessmentRequest).toEqual({ deadline: '2026-10-20', sentDate: '2026-10-08' });
  });

  test('rejects a deadline that is not after today, storing nothing and emailing nobody', async () => {
    for (const deadline of ['2026-10-08', '2026-10-01']) {
      const response = await request(app).post(REQUEST_PATH).send({ deadline }).expect(400);
      expect(response.body).toEqual({ error: 'The deadline must be after today' });
    }
    const classes = await request(app).get('/api/classes').expect(200);
    expect(classes.body[0].selfAssessmentRequest).toBeNull();
    expect(mailer.sent()).toEqual([]);
  });

  test('rejects a class with no enrolled students', async () => {
    await request(app).post('/api/classes').send({ topic: 'ESS', semester: 1, year: 2027 }).expect(201);
    const response = await request(app).post('/api/classes/ESS-2027-1/self-assessment-request').send({ deadline: '2026-10-20' }).expect(400);
    expect(response.body).toEqual({ error: 'The class has no enrolled students' });
    expect(mailer.sent()).toEqual([]);
  });
});

describe('POST self-assessment-reminders', () => {
  beforeEach(() => setUp());

  test('rejects a class whose self-assessment was not requested', async () => {
    const response = await request(app).post(REMINDERS_PATH).expect(400);
    expect(response.body).toEqual({ error: 'The self-assessment of the class was not requested yet' });
  });

  test('reminds the students with pending self-assessment, and records today as their last reminder', async () => {
    await request(app).post(REQUEST_PATH).send({ deadline: '2026-10-20' }).expect(201);
    mailer.clear();
    clock.set('2026-10-19');
    const response = await request(app).post(REMINDERS_PATH).expect(200);
    expect(response.body).toEqual({ remindedStudents: 1 });
    expect(mailer.sent().map(e => [e.to, e.subject])).toEqual([['henrique@cin.ufpe.br', 'Self-assessment reminder']]);
    const enrollments = await request(app).get(`${CLASS_PATH}/enrollments`).expect(200);
    expect(enrollments.body.map((e: any) => e.lastSelfAssessmentReminder)).toEqual([null, '2026-10-19']);
  });

  test('rejects a reminder after the deadline', async () => {
    await request(app).post(REQUEST_PATH).send({ deadline: '2026-10-20' }).expect(201);
    clock.set('2026-10-21');
    const response = await request(app).post(REMINDERS_PATH).expect(400);
    expect(response.body).toEqual({ error: 'The self-assessment deadline 20/10/2026 has passed' });
  });

  test('reminds nobody, successfully, when every student has completed the self-assessment', async () => {
    await request(app).post(REQUEST_PATH).send({ deadline: '2026-10-20' }).expect(201);
    await request(app).put(`${CLASS_PATH}/enrollments/${henrique.cpf}/self-assessment`).send({ grades: ALL_GOALS }).expect(200);
    mailer.clear();
    expect((await request(app).post(REMINDERS_PATH).expect(200)).body).toEqual({ remindedStudents: 0 });
    expect(mailer.sent()).toEqual([]);
  });
});

describe('GET self-assessment-status', () => {
  beforeEach(() => setUp());

  test('tells the request (null while not made) and the status of each student', async () => {
    const before = await request(app).get(STATUS_PATH).expect(200);
    expect(before.body.request).toBeNull();
    await request(app).post(REQUEST_PATH).send({ deadline: '2026-10-20' }).expect(201);
    await request(app).post(REMINDERS_PATH).expect(200);
    const response = await request(app).get(STATUS_PATH).expect(200);
    expect(response.body).toEqual({
      request: { deadline: '2026-10-20', sentDate: '2026-10-08' },
      students: [
        { student: ian, status: 'Completed', goalsGraded: 6, lastReminder: null },
        { student: henrique, status: 'Pending', goalsGraded: 0, lastReminder: '2026-10-08' }
      ]
    });
  });

  test('after the deadline, the students who have not completed it are "Not submitted"', async () => {
    await request(app).post(REQUEST_PATH).send({ deadline: '2026-10-20' }).expect(201);
    clock.set('2026-10-20');
    expect((await request(app).get(STATUS_PATH).expect(200)).body.students.map((s: any) => s.status)).toEqual(['Completed', 'Pending']);
    clock.set('2026-10-21');
    expect((await request(app).get(STATUS_PATH).expect(200)).body.students.map((s: any) => s.status)).toEqual(['Completed', 'Not submitted']);
  });
});

test('every endpoint reports an unknown class as not found', async () => {
  await setUp();
  const unknown = '/api/classes/Nope-2026-2';
  for (const sent of [
    request(app).post(`${unknown}/self-assessment-request`).send({ deadline: '2026-10-20' }),
    request(app).post(`${unknown}/self-assessment-reminders`),
    request(app).get(`${unknown}/self-assessment-status`)
  ]) {
    expect((await sent.expect(404)).body).toEqual({ error: 'Class not found' });
  }
});

describe('Test routes of the feature', () => {
  test('are not available unless the application is built for the acceptance tests', async () => {
    app = newTestApp();
    await request(app).get('/api/test/emails').expect(404);
    await request(app).delete('/api/test/emails').expect(404);
    await request(app).put(`/api/test/classes/ESS-2026-2/enrollments/${ian.cpf}/last-reminder`).send({ date: '2026-10-15' }).expect(404);
  });

  test('list and clear the emails sent', async () => {
    await setUp(true);
    await request(app).post(REQUEST_PATH).send({ deadline: '2026-10-20' }).expect(201);
    const emails = await request(app).get('/api/test/emails').expect(200);
    expect(emails.body).toEqual([expect.objectContaining({ to: 'henrique@cin.ufpe.br', subject: 'Self-assessment request' })]);
    expect(emails.body[0].body).toContain('20/10/2026');
    await request(app).delete('/api/test/emails').expect(204);
    expect((await request(app).get('/api/test/emails').expect(200)).body).toEqual([]);
  });

  test('set the last reminder of an enrolled student, validating the date and the enrollment', async () => {
    await setUp(true);
    const path = (cpf: string) => `/api/test/classes/ESS-2026-2/enrollments/${cpf}/last-reminder`;
    await request(app).put(path(henrique.cpf)).send({ date: '2026-10-15' }).expect(204);
    const status = await request(app).get(STATUS_PATH).expect(200);
    expect(status.body.students[1].lastReminder).toBe('2026-10-15');
    expect((await request(app).put(path(henrique.cpf)).send({ date: '15/10/2026' }).expect(400)).body)
      .toEqual({ error: 'Date must be a date in the format yyyy-mm-dd' });
    expect((await request(app).put(path('987.654.321-00')).send({ date: '2026-10-15' }).expect(404)).body)
      .toEqual({ error: 'Student not enrolled in this class' });
  });
});
