import { Student } from '../models/Student';
import { Class } from '../models/Class';
import { EVALUATION_GOALS } from '../models/Evaluation';
import { formatDate } from '../models/Dates';
import { Email } from './Mailer';

/**
 * The emails of the self-assessment request: what a student receives when
 * the professor requests the self-assessment, and when the professor reminds
 * the students who have not completed it. Dates are given as ISO dates and
 * written dd/mm/yyyy.
 */

export const REQUEST_SUBJECT = 'Self-assessment request';
export const REMINDER_SUBJECT = 'Self-assessment reminder';

const goalList = (goals: readonly string[]) => goals.map(goal => `  - ${goal}`).join('\n');

const closing = (deadline: string) => [
  `Submit it in the "My self-assessment" tab of the Teaching Assistant until ${formatDate(deadline)}, inclusive.`,
  'You can change it as many times as you want until then; after the deadline it is no longer accepted.',
  '',
  'Teaching Assistant'
];

/** The email that asks a student for the self-assessment of a class. */
export function requestEmail(student: Student, classObj: Class, deadline: string): Email {
  return {
    to: student.getEmail(),
    subject: REQUEST_SUBJECT,
    body: [
      `Hello, ${student.getName()},`,
      '',
      `The professor of ${classObj.getDisplayName()} requested your self-assessment.`,
      'Please assign yourself a grade (MANA, MPA or MA) for each goal of the class:',
      goalList(EVALUATION_GOALS),
      '',
      ...closing(deadline)
    ].join('\n')
  };
}

/** The email that reminds a student of the goals still without a self-assessment grade. */
export function reminderEmail(student: Student, classObj: Class, deadline: string, missingGoals: readonly string[]): Email {
  return {
    to: student.getEmail(),
    subject: REMINDER_SUBJECT,
    body: [
      `Hello, ${student.getName()},`,
      '',
      `Your self-assessment of ${classObj.getDisplayName()} is not completed yet.`,
      'These goals still have no grade:',
      goalList(missingGoals),
      '',
      ...closing(deadline)
    ].join('\n')
  };
}
