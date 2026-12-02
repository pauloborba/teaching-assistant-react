import { Student } from './Student';
import { Evaluation, EvaluationGrade } from './Evaluation';
import type { AverageCalculationSpecification } from './AverageCalculationSpecification';

/**
 * A student's participation in a class: the grades of the learning goals,
 * the averages (null until computed) and whether the student failed by
 * absence. At most one evaluation per goal.
 */
export class Enrollment {
  private student: Student;
  private evaluations: Evaluation[];
  // Student's average before the final exam (null until computed)
  private averageBeforeFinalExam: number | null;
  // Student's average after the final exam (null until computed)
  private averageAfterFinalExam: number | null;
  private failedByAbsence: boolean;

  constructor(
    student: Student,
    evaluations: Evaluation[] = [],
    averageBeforeFinalExam: number | null = null,
    averageAfterFinalExam: number | null = null,
    failedByAbsence: boolean = false,
    private readonly getSpecification?: () => AverageCalculationSpecification
  ) {
    this.student = student;
    this.evaluations = evaluations;
    this.averageBeforeFinalExam = averageBeforeFinalExam;
    this.averageAfterFinalExam = averageAfterFinalExam;
    this.failedByAbsence = failedByAbsence;
  }

  // Get student
  getStudent(): Student {
    return this.student;
  }

  // Get evaluations
  getEvaluations(): Evaluation[] {
    return [...this.evaluations]; // Return copy to prevent external modification
  }

  // Uses the current class specification to calculate the rounded average.
  calculateAverageBeforeFinalExam(): number | null {
    const specification = this.getSpecification?.();
    return specification?.calculateRoundedAverage(this.getEvaluations()) ?? null;
  }

  // Computes the student's average after the final exam
  calculateAverageAfterFinalExam(): number {
    throw new Error('calculateAverage() not implemented yet');
  }

  // Get the student's average before the final exam
  getAverageBeforeFinalExam(): number | null {
    return this.calculateAverageBeforeFinalExam();
  }

  // Set the student's average before the final exam
  setAverageBeforeFinalExam(averageBeforeFinalExam: number | null){
    this.averageBeforeFinalExam = averageBeforeFinalExam;
  }

  // Get the student's average after the final exam
  getAverageAfterFinalExam(): number | null {
    return this.averageAfterFinalExam;
  }

  // Set the student's average after the final exam
  setAverageAfterFinalExam(averageAfterFinalExam: number | null){
    this.averageAfterFinalExam = averageAfterFinalExam;
  }

  // Get whether the student failed by absence
  getFailedByAbsence(): boolean {
    return this.failedByAbsence;
  }
  
  // Set whether the student failed by absence
  setFailedByAbsence(failedByAbsence: boolean){
    this.failedByAbsence = failedByAbsence;
  }

  // Add or update an evaluation
  addOrUpdateEvaluation(goal: string, grade: EvaluationGrade): void {
    const existingIndex = this.evaluations.findIndex(evaluation => evaluation.getGoal() === goal);
    if (existingIndex >= 0) {
      this.evaluations[existingIndex].setGrade(grade);
    } else {
      this.evaluations.push(new Evaluation(goal, grade));
    }
  }

  // Remove an evaluation
  removeEvaluation(goal: string): boolean {
    const existingIndex = this.evaluations.findIndex(evaluation => evaluation.getGoal() === goal);
    if (existingIndex >= 0) {
      this.evaluations.splice(existingIndex, 1);
      return true;
    }
    return false;
  }

  // Get evaluation for a specific goal
  getEvaluationForGoal(goal: string): Evaluation | undefined {
    return this.evaluations.find(evaluation => evaluation.getGoal() === goal);
  }

  // Convert to JSON for API responses
  toJSON() {
    return {
      student: this.student.toJSON(),
      evaluations: this.evaluations.map(evaluation => evaluation.toJSON()),
      averageBeforeFinalExam: this.getAverageBeforeFinalExam(),
      averageAfterFinalExam: this.averageAfterFinalExam,
      failedByAbsence: this.failedByAbsence
    };
  }

  // Create Enrollment from JSON object
  static fromJSON(data: { 
    student: any; 
    evaluations: any[];
    averageBeforeFinalExam?: number;
    averageAfterFinalExam?: number;
    failedByAbsence?: boolean;
  }, student: Student, getSpecification?: () => AverageCalculationSpecification): Enrollment {
    const evaluations = data.evaluations
      ? data.evaluations.map((evalData: any) => Evaluation.fromJSON(evalData))
      : [];
    
    const averageBeforeFinalExam = data.averageBeforeFinalExam ?? null;
    const averageAfterFinalExam = data.averageAfterFinalExam ?? null;
    const failedByAbsence = data.failedByAbsence ?? false;
    
    return new Enrollment(student, evaluations, averageBeforeFinalExam, averageAfterFinalExam, failedByAbsence, getSpecification);
  }
}
