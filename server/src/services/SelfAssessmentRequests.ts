import { Class } from '../models/Class';
import { Student } from '../models/Student';
import { SelfAssessmentRequest, deadlinePassed } from '../models/SelfAssessmentRequest';
import { DomainError } from '../models/DomainError';
import { Mailer } from './Mailer';
import { reminderEmail, requestEmail } from './SelfAssessmentEmails';

/** Not submitted: the deadline has passed and the self-assessment is still incomplete. */
export const NOT_SUBMITTED = 'Not submitted';

export type SelfAssessmentStatus = 'Completed' | 'Pending' | typeof NOT_SUBMITTED;

/** Where a student of the class stands in the self-assessment. */
export interface StudentSelfAssessmentStatus {
  student: Student;
  status: SelfAssessmentStatus;
  /** How many of the goals of the class have a self-assessment grade */
  goalsGraded: number;
  /** The date (ISO) of the last reminder sent to the student, null if none */
  lastReminder: string | null;
}

export interface SelfAssessmentStatusReport {
  request: SelfAssessmentRequest | null;
  students: StudentSelfAssessmentStatus[];
}

export interface RequestOutcome {
  request: SelfAssessmentRequest;
  /** How many students were asked for the self-assessment by email */
  notifiedStudents: number;
}

export interface ReminderOutcome {
  /** How many students were reminded by email */
  remindedStudents: number;
}

export const NO_ENROLLED_STUDENTS = 'The class has no enrolled students';
export const DEADLINE_NOT_AFTER_TODAY = 'The deadline must be after today';
export const NOT_REQUESTED_YET = 'The self-assessment of the class was not requested yet';
export { deadlinePassed };

/**
 * The professor's requests for the self-assessment of a class, and the
 * reminders to the students who have not completed it (domain service).
 *
 * A student has completed the self-assessment when every goal of the class
 * has a self-assessment grade. The request and the reminders are sent by
 * email only to the students who have not. Once requested, the
 * self-assessment is accepted only up to, and including, the deadline.
 *
 * Every operation checks all its rules before changing anything: when one is
 * violated, nothing is stored and no email is sent.
 */
export class SelfAssessmentRequests {
  constructor(private readonly mailer: Mailer) {}

  /**
   * Requests the self-assessment of the class, with the given deadline, on
   * the given day (ISO dates), and asks each student who has not completed it
   * by email. A new request replaces the previous one.
   */
  request(classObj: Class, deadline: string, today: string): RequestOutcome {
    if (classObj.getEnrollments().length === 0) {
      throw new DomainError(NO_ENROLLED_STUDENTS);
    }
    if (deadline <= today) {
      throw new DomainError(DEADLINE_NOT_AFTER_TODAY);
    }
    const request = classObj.requestSelfAssessment(deadline, today);
    const pending = classObj.pendingSelfAssessmentEnrollments();
    for (const enrollment of pending) {
      this.mailer.send(requestEmail(enrollment.getStudent(), classObj, deadline));
    }
    return { request, notifiedStudents: pending.length };
  }

  /**
   * Reminds by email, on the given day (ISO date), each student who has not
   * completed the self-assessment, and records it as their last reminder.
   * Accepted up to, and including, the deadline of the request.
   */
  remind(classObj: Class, today: string): ReminderOutcome {
    const request = classObj.getSelfAssessmentRequest();
    if (!request) {
      throw new DomainError(NOT_REQUESTED_YET);
    }
    if (!request.isOpenOn(today)) {
      throw new DomainError(deadlinePassed(request.deadline));
    }
    const pending = classObj.pendingSelfAssessmentEnrollments();
    for (const enrollment of pending) {
      this.mailer.send(reminderEmail(enrollment.getStudent(), classObj, request.deadline, enrollment.missingSelfAssessmentGoals()));
      enrollment.recordSelfAssessmentReminder(today);
    }
    return { remindedStudents: pending.length };
  }

  /**
   * The request of the class and the self-assessment status of each student, in enrollment order.
   * A student who has not completed it is Pending while the self-assessment can still be
   * submitted, and "Not submitted" once the request's deadline has passed. Changes nothing.
   */
  status(classObj: Class, today: string): SelfAssessmentStatusReport {
    const request = classObj.getSelfAssessmentRequest();
    const deadlinePassedForAll = request !== null && !request.isOpenOn(today);
    return {
      request,
      students: classObj.getEnrollments().map(enrollment => ({
        student: enrollment.getStudent(),
        status: enrollment.hasCompletedSelfAssessment() ? 'Completed' : deadlinePassedForAll ? NOT_SUBMITTED : 'Pending',
        goalsGraded: enrollment.gradedSelfAssessmentGoals(),
        lastReminder: enrollment.getLastSelfAssessmentReminder()
      }))
    };
  }
}
