import { Student } from '../models/Student';
import { Class } from '../models/Class';
import { Enrollment } from '../models/Enrollment';
import { EVALUATION_GOALS, Evaluation } from '../models/Evaluation';
import { DomainError } from '../models/DomainError';
import { DEFAULT_AVERAGE_CALCULATION_SPECIFICATION } from '../models/AverageCalculationSpecification';
import { RecordingMailer } from '../services/Mailer';
import { SelfAssessmentRequests } from '../services/SelfAssessmentRequests';

/**
 * Class tests of the self-assessment requests service, with the real domain
 * objects and a mailer that only records the emails. The first tests follow
 * the scenarios of features/self-assessment-request.feature (same class,
 * students and dates); the others check the boundaries of each rule.
 */

const DEADLINE = '2026-10-20';
const BEFORE_DEADLINE = '2026-10-19';
const AFTER_DEADLINE = '2026-10-21';

let ess: Class;
let ian: Enrollment;
let henrique: Enrollment;
let matheus: Enrollment;
let mailer: RecordingMailer;
let requests: SelfAssessmentRequests;

beforeEach(() => {
  ess = new Class('ESS', 2, 2026, DEFAULT_AVERAGE_CALCULATION_SPECIFICATION);
  ian = ess.addEnrollment(new Student('Ian Monteiro', '111.444.777-35', 'ian@cin.ufpe.br'));
  henrique = ess.addEnrollment(new Student('Henrique Xavier', '123.456.789-01', 'henrique@cin.ufpe.br'));
  matheus = ess.addEnrollment(new Student('Matheus Menezes', '987.654.321-00', 'matheus@cin.ufpe.br'));
  mailer = new RecordingMailer();
  requests = new SelfAssessmentRequests(mailer);
});

const completeAll = (enrollment: Enrollment) =>
  enrollment.submitSelfAssessment(EVALUATION_GOALS.map(goal => new Evaluation(goal, 'MA')));
const completeAllBut = (enrollment: Enrollment, missing: string) =>
  enrollment.submitSelfAssessment(EVALUATION_GOALS.filter(goal => goal !== missing).map(goal => new Evaluation(goal, 'MA')));

const recipientsOf = (subject: string) => mailer.sent().filter(e => e.subject === subject).map(e => e.to);
const lastReminders = () => ess.getEnrollments().map(e => e.getLastSelfAssessmentReminder());

/** Runs an operation that must be rejected, and checks that it changed nothing and sent no email. */
function expectRejectedWithoutEffect(operation: () => unknown, message: string) {
  const before = JSON.stringify(ess.toJSON());
  const emailsBefore = mailer.sent().length;
  expect(operation).toThrow(new DomainError(message));
  expect(JSON.stringify(ess.toJSON())).toBe(before);
  expect(mailer.sent()).toHaveLength(emailsBefore);
}

describe('request (scenarios)', () => {
  test('request the self-assessment of a class: every student is pending and asked', () => {
    const outcome = requests.request(ess, DEADLINE, BEFORE_DEADLINE);
    expect(outcome.notifiedStudents).toBe(3);
    expect(outcome.request.toJSON()).toEqual({ deadline: DEADLINE, sentDate: BEFORE_DEADLINE });
    expect(ess.getSelfAssessmentRequest()).toBe(outcome.request);
    expect(requests.status(ess, BEFORE_DEADLINE).students.map(s => [s.student.getName(), s.status, s.lastReminder])).toEqual([
      ['Ian Monteiro', 'Pending', null],
      ['Henrique Xavier', 'Pending', null],
      ['Matheus Menezes', 'Pending', null]
    ]);
  });

  test('the request is sent by email only to the students who have not completed the self-assessment', () => {
    completeAll(ian);
    completeAllBut(henrique, 'Design');
    const outcome = requests.request(ess, DEADLINE, BEFORE_DEADLINE);
    expect(outcome.notifiedStudents).toBe(2);
    expect(mailer.sent().map(e => [e.to, e.subject])).toEqual([
      ['henrique@cin.ufpe.br', 'Self-assessment request'],
      ['matheus@cin.ufpe.br', 'Self-assessment request']
    ]);
    expect(mailer.sent().every(e => e.body.includes('20/10/2026'))).toBe(true);
    expect(requests.status(ess, BEFORE_DEADLINE).students.map(s => s.status)).toEqual(['Completed', 'Pending', 'Pending']);
  });

  test('the request sends no email when every student has completed the self-assessment', () => {
    [ian, henrique, matheus].forEach(completeAll);
    expect(requests.request(ess, DEADLINE, BEFORE_DEADLINE).notifiedStudents).toBe(0);
    expect(ess.getSelfAssessmentRequest()?.toJSON()).toEqual({ deadline: DEADLINE, sentDate: BEFORE_DEADLINE });
    expect(mailer.sent()).toEqual([]);
  });

  test('reject a request with a past deadline', () => {
    expectRejectedWithoutEffect(() => requests.request(ess, '2026-10-01', '2026-10-02'), 'The deadline must be after today');
    expect(ess.getSelfAssessmentRequest()).toBeNull();
  });

  test('reject a request for a class with no enrolled students', () => {
    const empty = new Class('ESS', 1, 2027, DEFAULT_AVERAGE_CALCULATION_SPECIFICATION);
    expect(() => requests.request(empty, DEADLINE, BEFORE_DEADLINE)).toThrow(new DomainError('The class has no enrolled students'));
    expect(empty.getSelfAssessmentRequest()).toBeNull();
    expect(mailer.sent()).toEqual([]);
  });
});

describe('request (boundaries)', () => {
  test('a deadline of today is rejected, and one of tomorrow accepted', () => {
    expectRejectedWithoutEffect(() => requests.request(ess, DEADLINE, DEADLINE), 'The deadline must be after today');
    expect(requests.request(ess, DEADLINE, BEFORE_DEADLINE).notifiedStudents).toBe(3);
  });

  test('a class without students is rejected before the deadline is checked', () => {
    const empty = new Class('ESS', 1, 2027, DEFAULT_AVERAGE_CALCULATION_SPECIFICATION);
    expect(() => requests.request(empty, '2026-10-01', '2026-10-02')).toThrow('The class has no enrolled students');
  });

  test('a new request replaces the previous one and asks again the students still pending', () => {
    requests.request(ess, DEADLINE, '2026-10-08');
    completeAll(ian);
    mailer.clear();
    const outcome = requests.request(ess, '2026-10-30', '2026-10-10');
    expect(ess.getSelfAssessmentRequest()?.toJSON()).toEqual({ deadline: '2026-10-30', sentDate: '2026-10-10' });
    expect(outcome.notifiedStudents).toBe(2);
    expect(mailer.sent().every(e => e.body.includes('30/10/2026'))).toBe(true);
  });

  test('a rejected new request keeps the previous one', () => {
    requests.request(ess, DEADLINE, '2026-10-08');
    expectRejectedWithoutEffect(() => requests.request(ess, '2026-10-09', '2026-10-09'), 'The deadline must be after today');
    expect(ess.getSelfAssessmentRequest()?.deadline).toBe(DEADLINE);
  });
});

describe('remind (scenarios)', () => {
  beforeEach(() => requests.request(ess, DEADLINE, '2026-10-08'));
  beforeEach(() => mailer.clear());

  test('the reminder is sent only to the students with pending self-assessment', () => {
    completeAll(ian);
    expect(requests.remind(ess, BEFORE_DEADLINE)).toEqual({ remindedStudents: 2 });
    expect(recipientsOf('Self-assessment reminder')).toEqual(['henrique@cin.ufpe.br', 'matheus@cin.ufpe.br']);
    expect(mailer.sent().every(e => e.body.includes('20/10/2026'))).toBe(true);
    expect(lastReminders()).toEqual([null, BEFORE_DEADLINE, BEFORE_DEADLINE]);
  });

  test('fail to send a reminder after the deadline', () => {
    completeAll(ian);
    henrique.recordSelfAssessmentReminder('2026-10-15');
    expectRejectedWithoutEffect(() => requests.remind(ess, AFTER_DEADLINE), 'The self-assessment deadline 20/10/2026 has passed');
    expect(lastReminders()).toEqual([null, '2026-10-15', null]);
  });

  test('no reminder when all the students have completed the self-assessment', () => {
    [ian, henrique, matheus].forEach(completeAll);
    expect(requests.remind(ess, BEFORE_DEADLINE)).toEqual({ remindedStudents: 0 });
    expect(mailer.sent()).toEqual([]);
    expect(lastReminders()).toEqual([null, null, null]);
  });
});

describe('remind (boundaries)', () => {
  test('is rejected while the self-assessment was not requested', () => {
    expectRejectedWithoutEffect(() => requests.remind(ess, BEFORE_DEADLINE), 'The self-assessment of the class was not requested yet');
  });

  test('is accepted on the deadline, and rejected the day after', () => {
    requests.request(ess, DEADLINE, '2026-10-08');
    expect(requests.remind(ess, DEADLINE).remindedStudents).toBe(3);
    expectRejectedWithoutEffect(() => requests.remind(ess, AFTER_DEADLINE), 'The self-assessment deadline 20/10/2026 has passed');
  });

  test('each reminder lists the goals the student still misses', () => {
    requests.request(ess, DEADLINE, '2026-10-08');
    completeAllBut(henrique, 'Design');
    mailer.clear();
    requests.remind(ess, BEFORE_DEADLINE);
    const toHenrique = mailer.sent().find(e => e.to === 'henrique@cin.ufpe.br')!;
    expect(toHenrique.body).toContain('- Design');
    expect(toHenrique.body).not.toContain('- Tests');
    expect(mailer.sent().find(e => e.to === 'matheus@cin.ufpe.br')!.body).toContain('- Tests');
  });

  test('a later reminder updates the last reminder only of who is still pending', () => {
    requests.request(ess, DEADLINE, '2026-10-08');
    requests.remind(ess, '2026-10-12');
    completeAll(matheus);
    requests.remind(ess, '2026-10-18');
    expect(lastReminders()).toEqual(['2026-10-18', '2026-10-18', '2026-10-12']);
  });
});

describe('status', () => {
  test('tells the request, and for each student the status, the goals graded and the last reminder', () => {
    completeAll(ian);
    henrique.submitSelfAssessment([new Evaluation('Requirements', 'MA'), new Evaluation('Tests', 'MPA')]);
    requests.request(ess, DEADLINE, '2026-10-08');
    requests.remind(ess, BEFORE_DEADLINE);
    const report = requests.status(ess, BEFORE_DEADLINE);
    expect(report.request?.toJSON()).toEqual({ deadline: DEADLINE, sentDate: '2026-10-08' });
    expect(report.students.map(({ student, ...rest }) => ({ name: student.getName(), ...rest }))).toEqual([
      { name: 'Ian Monteiro', status: 'Completed', goalsGraded: 6, lastReminder: null },
      { name: 'Henrique Xavier', status: 'Pending', goalsGraded: 2, lastReminder: BEFORE_DEADLINE },
      { name: 'Matheus Menezes', status: 'Pending', goalsGraded: 0, lastReminder: BEFORE_DEADLINE }
    ]);
  });

  test('does not depend on the request: a class without one still has the status of its students', () => {
    completeAll(ian);
    const report = requests.status(ess, BEFORE_DEADLINE);
    expect(report.request).toBeNull();
    expect(report.students.map(s => s.status)).toEqual(['Completed', 'Pending', 'Pending']);
  });

  test('after the deadline, a student who has not completed it is "Not submitted" and one who has stays Completed', () => {
    completeAll(ian);
    henrique.submitSelfAssessment([new Evaluation('Requirements', 'MA')]);
    requests.request(ess, DEADLINE, '2026-10-08');
    expect(requests.status(ess, AFTER_DEADLINE).students.map(s => [s.status, s.goalsGraded])).toEqual([
      ['Completed', 6], ['Not submitted', 1], ['Not submitted', 0]
    ]);
  });

  test('on the deadline itself it is still Pending, and without a request it is never "Not submitted"', () => {
    requests.request(ess, DEADLINE, '2026-10-08');
    expect(requests.status(ess, DEADLINE).students.map(s => s.status)).toEqual(['Pending', 'Pending', 'Pending']);
    ess.cancelSelfAssessmentRequest();
    expect(requests.status(ess, AFTER_DEADLINE).students.map(s => s.status)).toEqual(['Pending', 'Pending', 'Pending']);
  });
});
