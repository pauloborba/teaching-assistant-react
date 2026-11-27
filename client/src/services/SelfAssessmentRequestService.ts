import { get, request, sendJson } from './apiClient';
import { classPath } from './ClassService';
import {
  SelfAssessmentReminderOutcome, SelfAssessmentRequestOutcome, SelfAssessmentStatusReport
} from '../types/SelfAssessmentStatus';

/** Access to the professor's self-assessment requests and reminders, and to the status of the students. */
export const selfAssessmentRequestService = {
  /** Requests the self-assessment of a class with the given deadline (ISO date); the pending students are emailed. */
  request: (classId: string, deadline: string): Promise<SelfAssessmentRequestOutcome> =>
    sendJson('POST', `${classPath(classId)}/self-assessment-request`, { deadline }, 'Failed to request the self-assessment'),

  /** Reminds by email the students of a class who have not completed the self-assessment. */
  remind: (classId: string): Promise<SelfAssessmentReminderOutcome> =>
    request(`${classPath(classId)}/self-assessment-reminders`, 'Failed to send the reminder', { method: 'POST' }),

  /** The self-assessment request of a class and the status of each student. */
  getStatus: (classId: string): Promise<SelfAssessmentStatusReport> =>
    get(`${classPath(classId)}/self-assessment-status`, 'Failed to load the self-assessment status')
};
