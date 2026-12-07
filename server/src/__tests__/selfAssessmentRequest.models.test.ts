import { Student } from '../models/Student';
import { Class } from '../models/Class';
import { Enrollment } from '../models/Enrollment';
import { EVALUATION_GOALS, Evaluation } from '../models/Evaluation';
import { DomainError } from '../models/DomainError';
import { DEFAULT_AVERAGE_CALCULATION_SPECIFICATION } from '../models/AverageCalculationSpecification';

/**
 * Class (unit) tests of what the domain objects know for the self-assessment
 * request feature: whether a student completed the self-assessment, and the
 * date of the last reminder. Not derived from the scenarios: they check the
 * rules and boundary cases of each method.
 */

const ian = () => new Student('Ian Monteiro', '111.444.777-35', 'ian@cin.ufpe.br');
const henrique = () => new Student('Henrique Xavier', '123.456.789-01', 'henrique@cin.ufpe.br');
const newClass = () => new Class('ESS', 2, 2026, DEFAULT_AVERAGE_CALCULATION_SPECIFICATION);

/** Self-assessment grades for the given goals. */
const graded = (goals: readonly string[]) => goals.map(goal => new Evaluation(goal, 'MA'));
const ALL_BUT_DESIGN = EVALUATION_GOALS.filter(goal => goal !== 'Design');

describe('Enrollment self-assessment completion', () => {
  test('a student without grades has graded no goal and misses all of them', () => {
    const enrollment = new Enrollment(ian());
    expect(enrollment.hasCompletedSelfAssessment()).toBe(false);
    expect(enrollment.gradedSelfAssessmentGoals()).toBe(0);
    expect(enrollment.missingSelfAssessmentGoals()).toEqual([...EVALUATION_GOALS]);
  });

  test('a student with a grade for each of the six goals has completed it', () => {
    const enrollment = new Enrollment(ian());
    enrollment.submitSelfAssessment(graded(EVALUATION_GOALS));
    expect(enrollment.hasCompletedSelfAssessment()).toBe(true);
    expect(enrollment.gradedSelfAssessmentGoals()).toBe(6);
    expect(enrollment.missingSelfAssessmentGoals()).toEqual([]);
  });

  test('one goal without grade is enough for the self-assessment to be pending', () => {
    const enrollment = new Enrollment(ian());
    enrollment.submitSelfAssessment(graded(ALL_BUT_DESIGN));
    expect(enrollment.hasCompletedSelfAssessment()).toBe(false);
    expect(enrollment.gradedSelfAssessmentGoals()).toBe(5);
    expect(enrollment.missingSelfAssessmentGoals()).toEqual(['Design']);
  });

  test('only the self-assessment counts: the professor grades do not complete it', () => {
    const enrollment = new Enrollment(ian());
    EVALUATION_GOALS.forEach(goal => enrollment.addOrUpdateEvaluation(goal, 'MA'));
    expect(enrollment.hasCompletedSelfAssessment()).toBe(false);
  });

  test('the missing goals keep the order of the goals of the class', () => {
    const enrollment = new Enrollment(ian());
    enrollment.submitSelfAssessment(graded(['Tests', 'Requirements']));
    expect(enrollment.missingSelfAssessmentGoals()).toEqual(['Configuration Management', 'Project Management', 'Design', 'Refactoring']);
  });
});

describe('Enrollment last self-assessment reminder', () => {
  test('is null until a reminder is recorded, and then the date of the latest one', () => {
    const enrollment = new Enrollment(ian());
    expect(enrollment.getLastSelfAssessmentReminder()).toBeNull();
    enrollment.recordSelfAssessmentReminder('2026-10-15');
    enrollment.recordSelfAssessmentReminder('2026-10-19');
    expect(enrollment.getLastSelfAssessmentReminder()).toBe('2026-10-19');
  });

  test('accepts only ISO dates, keeping the previous reminder', () => {
    const enrollment = new Enrollment(ian());
    enrollment.recordSelfAssessmentReminder('2026-10-15');
    for (const date of ['15/10/2026', '2026-02-30', '']) {
      expect(() => enrollment.recordSelfAssessmentReminder(date)).toThrow(DomainError);
    }
    expect(enrollment.getLastSelfAssessmentReminder()).toBe('2026-10-15');
  });

  test('is kept in the JSON, and read as null from JSON written before reminders existed', () => {
    const enrollment = new Enrollment(ian());
    expect(enrollment.toJSON().lastSelfAssessmentReminder).toBeNull();
    enrollment.recordSelfAssessmentReminder('2026-10-15');
    const json = enrollment.toJSON();
    expect(json.lastSelfAssessmentReminder).toBe('2026-10-15');
    expect(Enrollment.fromJSON(json, ian()).getLastSelfAssessmentReminder()).toBe('2026-10-15');
    const { lastSelfAssessmentReminder, ...legacy } = json;
    expect(Enrollment.fromJSON(legacy, ian()).getLastSelfAssessmentReminder()).toBeNull();
  });
});

describe('Class pending self-assessments', () => {
  test('are the enrollments of the students who have not completed it, in enrollment order', () => {
    const classObj = newClass();
    const ianEnrollment = classObj.addEnrollment(ian());
    const henriqueEnrollment = classObj.addEnrollment(henrique());
    expect(classObj.pendingSelfAssessmentEnrollments()).toEqual([ianEnrollment, henriqueEnrollment]);
    ianEnrollment.submitSelfAssessment(graded(EVALUATION_GOALS));
    expect(classObj.pendingSelfAssessmentEnrollments()).toEqual([henriqueEnrollment]);
    henriqueEnrollment.submitSelfAssessment(graded(EVALUATION_GOALS));
    expect(classObj.pendingSelfAssessmentEnrollments()).toEqual([]);
  });

  test('a class without students has none', () => {
    expect(newClass().pendingSelfAssessmentEnrollments()).toEqual([]);
  });

  test('the display name is the one the scenarios use', () => {
    expect(newClass().getDisplayName()).toBe('ESS (2026/2)');
  });
});
