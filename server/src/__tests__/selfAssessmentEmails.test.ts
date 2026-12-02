import { Student } from '../models/Student';
import { Class } from '../models/Class';
import { EVALUATION_GOALS } from '../models/Evaluation';
import { DEFAULT_AVERAGE_CALCULATION_SPECIFICATION } from '../models/AverageCalculationSpecification';
import { REMINDER_SUBJECT, REQUEST_SUBJECT, reminderEmail, requestEmail } from '../services/SelfAssessmentEmails';

/** Class (unit) tests of the emails a student receives for the self-assessment request. */

const henrique = new Student('Henrique Xavier', '123.456.789-01', 'henrique@cin.ufpe.br');
const ess = new Class('ESS', 2, 2026, DEFAULT_AVERAGE_CALCULATION_SPECIFICATION);

describe('requestEmail', () => {
  const email = requestEmail(henrique, ess, '2026-10-20');

  test('is addressed to the student, with the subject the scenarios name', () => {
    expect(email.to).toBe('henrique@cin.ufpe.br');
    expect(email.subject).toBe(REQUEST_SUBJECT);
    expect(REQUEST_SUBJECT).toBe('Self-assessment request');
  });

  test('greets the student and names the class and the deadline, written dd/mm/yyyy', () => {
    expect(email.body).toMatch(/^Hello, Henrique Xavier,/);
    expect(email.body).toContain('ESS (2026/2)');
    expect(email.body).toContain('until 20/10/2026');
    expect(email.body).toContain('after the deadline it is no longer accepted');
    expect(email.body).not.toContain('2026-10-20');
  });

  test('lists every goal to grade and tells where to submit', () => {
    for (const goal of EVALUATION_GOALS) {
      expect(email.body).toContain(`- ${goal}`);
    }
    expect(email.body).toContain('"My self-assessment" tab');
  });
});

describe('reminderEmail', () => {
  const email = reminderEmail(henrique, ess, '2026-10-20', ['Design', 'Tests']);

  test('is addressed to the student, with the subject the scenarios name', () => {
    expect(email.to).toBe('henrique@cin.ufpe.br');
    expect(email.subject).toBe(REMINDER_SUBJECT);
    expect(REMINDER_SUBJECT).toBe('Self-assessment reminder');
  });

  test('names the class and the deadline, and lists only the goals still without grade', () => {
    expect(email.body).toMatch(/^Hello, Henrique Xavier,/);
    expect(email.body).toContain('ESS (2026/2)');
    expect(email.body).toContain('until 20/10/2026');
    expect(email.body).toContain('- Design');
    expect(email.body).toContain('- Tests');
    expect(email.body).not.toContain('- Requirements');
  });
});
