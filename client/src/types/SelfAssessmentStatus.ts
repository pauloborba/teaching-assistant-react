import { Student } from './Student';
import { SelfAssessmentRequest } from './Class';

export type SelfAssessmentStatusName = 'Completed' | 'Pending';

/** Where a student of the class stands in the self-assessment. */
export interface StudentSelfAssessmentStatus {
  student: Student;
  /** Completed when every goal of the class has a self-assessment grade */
  status: SelfAssessmentStatusName;
  /** How many goals of the class have a self-assessment grade */
  goalsGraded: number;
  /** The date (ISO) of the last reminder sent to the student, null if none */
  lastReminder: string | null;
}

/** The self-assessment request of a class (null while not made) and the status of each student. */
export interface SelfAssessmentStatusReport {
  request: SelfAssessmentRequest | null;
  students: StudentSelfAssessmentStatus[];
}

/** The answer to a self-assessment request. */
export interface SelfAssessmentRequestOutcome extends SelfAssessmentRequest {
  /** How many students were asked for the self-assessment by email */
  notifiedStudents: number;
}

/** The answer to a reminder. */
export interface SelfAssessmentReminderOutcome {
  /** How many students were reminded by email */
  remindedStudents: number;
}
