import { Class } from '../models/Class';
import { Student } from '../models/Student';
import { Report } from '../models/Report';
import {
  AverageCalculationSpecification, DEFAULT_AVERAGE_CALCULATION_SPECIFICATION
} from '../models/AverageCalculationSpecification';
import { EVALUATION_GOALS, Grade } from '../models/Evaluation';

const newClass = (spec = DEFAULT_AVERAGE_CALCULATION_SPECIFICATION) => new Class('ESS', 2, 2026, spec);
const student = (n: number) => new Student(`Student ${n}`, String(90000000000 + n), `student${n}@example.test`);

describe('Report model', () => {
  test('regenerates statistics after a grade is updated or removed, without stale results', () => {
    const classObj = newClass();
    const enrollment = classObj.addEnrollment(student(1));
    EVALUATION_GOALS.forEach(goal => enrollment.addOrUpdateEvaluation(goal, 'MA'));
    const report = new Report(classObj);
    const first = report.generate();
    expect(first.studentsAverage).toBe(10);
    expect(first.approvedCount).toBe(1);

    enrollment.addOrUpdateEvaluation('Design', 'MANA');
    const second = report.generate();
    expect(second.studentsAverage).toBe(8.33);
    expect(second.evaluationPerformance.find(metric => metric.goal === 'Design')).toEqual({
      goal: 'Design', averageGrade: 0, gradeDistribution: { MANA: 1, MPA: 0, MA: 0 }, evaluatedStudents: 1
    });
    expect(first.evaluationPerformance.find(metric => metric.goal === 'Design')?.averageGrade).toBe(10);

    enrollment.removeEvaluation('Design');
    const third = report.generate();
    expect(third.evaluationPerformance.map(metric => metric.goal)).not.toContain('Design');
    expect(third.evaluationPerformance).toHaveLength(5);
  });

  test('keeps each status count consistent with the reported students and separates enrollment from evaluation', () => {
    const classObj = newClass();
    classObj.addEnrollment(student(1)).setAverageBeforeFinalExam(8);
    classObj.addEnrollment(student(2)).setAverageBeforeFinalExam(5);
    const final = classObj.addEnrollment(student(3));
    final.setAverageBeforeFinalExam(5);
    final.setAverageAfterFinalExam(6);
    classObj.addEnrollment(student(4)).setAverageBeforeFinalExam(0);
    classObj.addEnrollment(student(5)); // not evaluated
    const report = new Report(classObj).generate();
    expect(report.totalEnrolled).toBe(5);
    expect(report.evaluatedStudentsCount).toBe(4);
    expect(report.studentsAverage).toBe(4.75);
    expect(report.students).toHaveLength(4);
    expect(report.students.map(entry => entry.studentId)).not.toContain(student(5).getCPF());
    expect([report.approvedCount, report.inFinalCount, report.approvedFinalCount, report.notApprovedCount]).toEqual([1, 1, 1, 1]);
    expect(report.students.filter(entry => entry.status === 'APPROVED')).toHaveLength(report.approvedCount);
    expect(report.students.filter(entry => entry.status === 'IN_FINAL')).toHaveLength(report.inFinalCount);
    expect(report.students.filter(entry => entry.status === 'APPROVED_FINAL')).toHaveLength(report.approvedFinalCount);
    expect(report.students.filter(entry => entry.status === 'FAILED')).toHaveLength(report.notApprovedCount);
  });

  test('prefers a stored final average over earlier averages and concepts without writing to the enrollment', () => {
    const classObj = newClass();
    const enrollment = classObj.addEnrollment(student(1));
    EVALUATION_GOALS.forEach(goal => enrollment.addOrUpdateEvaluation(goal, 'MANA'));
    enrollment.setAverageBeforeFinalExam(5);
    enrollment.setAverageAfterFinalExam(6);
    const before = JSON.stringify(classObj.toJSON());
    const report = new Report(classObj).generate();
    expect(report.students).toEqual([{ studentId: student(1).getCPF(), name: 'Student 1', finalGrade: 6, status: 'APPROVED_FINAL' }]);
    expect(report.studentsAverage).toBe(6);
    expect(JSON.stringify(classObj.toJSON())).toBe(before);
  });

  test('returns independent report data and serializes the Date to an ISO JSON string', () => {
    const classObj = newClass();
    const enrollment = classObj.addEnrollment(student(1));
    enrollment.setAverageBeforeFinalExam(8);
    enrollment.addOrUpdateEvaluation('Design', 'MA');
    const report = new Report(classObj);
    const first = report.generate();
    first.students[0].finalGrade = 0;
    first.evaluationPerformance[0].gradeDistribution.MA = 0;
    const second = report.toJSON();
    expect(second.students[0].finalGrade).toBe(8);
    expect(second.evaluationPerformance[0].gradeDistribution.MA).toBe(1);
    expect(second.generatedAt).toBeInstanceOf(Date);
    expect(JSON.parse(JSON.stringify(second)).generatedAt).toBe(second.generatedAt.toISOString());
    expect(JSON.parse(JSON.stringify(report)).students[0].finalGrade).toBe(8);
  });

  test('uses configured concept points, including zero, without applying a goal weight to that goal metric', () => {
    const spec = new AverageCalculationSpecification(
      new Map<Grade, number>([['MA', 9], ['MPA', 5], ['MANA', 0]]),
      new Map(EVALUATION_GOALS.map(goal => [goal, goal === 'Design' ? 2 : 1]))
    );
    const classObj = newClass(spec);
    classObj.addEnrollment(student(1)).addOrUpdateEvaluation('Design', 'MA');
    classObj.addEnrollment(student(2)).addOrUpdateEvaluation('Design', 'MPA');
    classObj.addEnrollment(student(3)).addOrUpdateEvaluation('Design', 'MANA');
    classObj.addEnrollment(student(4));
    expect(spec.getGradeWeight('MANA')).toBe(0);
    expect(new Report(classObj).generate().evaluationPerformance).toEqual([{
      goal: 'Design', averageGrade: 4.67, gradeDistribution: { MANA: 1, MPA: 1, MA: 1 }, evaluatedStudents: 3
    }]);
  });

  test('distinguishes failures by grade from failures by absence and pending final exams', () => {
    const classObj = newClass();

    // Aprovado por média
    classObj.addEnrollment(student(1))
      .setAverageBeforeFinalExam(8);

    // Na final
    classObj.addEnrollment(student(2))
      .setAverageBeforeFinalExam(5);

    // Aprovado após a final
    const approvedFinal = classObj.addEnrollment(student(3));
    approvedFinal.setAverageBeforeFinalExam(5);
    approvedFinal.setAverageAfterFinalExam(6);

    // Reprovado diretamente por nota
    classObj.addEnrollment(student(4))
      .setAverageBeforeFinalExam(2);

    // Reprovado após a final
    const failedFinal = classObj.addEnrollment(student(5));
    failedFinal.setAverageBeforeFinalExam(5);
    failedFinal.setAverageAfterFinalExam(4);

    // Reprovado por falta, independentemente da nota
    const failedAbsence = classObj.addEnrollment(student(6));
    failedAbsence.setAverageBeforeFinalExam(9);
    failedAbsence.setFailedByAbsence(true);

    // Aluno sem avaliações
    classObj.addEnrollment(student(7));

    const report = new Report(classObj).generate();

    expect(report.totalEnrolled).toBe(7);
    expect(report.evaluatedStudentsCount).toBe(6);

    expect(report.approvedCount).toBe(1);
    expect(report.inFinalCount).toBe(1);
    expect(report.approvedFinalCount).toBe(1);

    expect(report.notApprovedCount).toBe(3);
    expect(report.failedByGradeCount).toBe(2);
    expect(report.failedByAbsenceCount).toBe(1);

    expect(report.notApprovedCount).toBe(
      report.failedByGradeCount! +
      report.failedByAbsenceCount!
    );
  });
});
