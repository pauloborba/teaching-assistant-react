import { Given, When, Then, DataTable } from '@cucumber/cucumber';
import expect from 'expect';
import {
  api, apiOk, classPath, classRef, cpfOf, createFreshClass, isoDate, rememberResponse, requireFixedToday
} from './support/api';
import { page, textOf } from './support/browser';

/**
 * Steps of the self-assessment request feature
 * (features/self-assessment-request.feature): the professor requests the
 * self-assessment of a class and reminds the students who have not completed
 * it, by email. The steps that only set the scene (classes, grades, today)
 * are in class-setup-steps.ts.
 */

/** A date as the scenarios write it (dd/mm/yyyy, or "today"), as an ISO date. */
const scenarioDateToIso = (date: string) => (date === 'today' ? requireFixedToday() : isoDate(date));

/** A date as the pages show it (dd/mm/yyyy); "today" is the date the scenario fixed. */
const shownDate = (date: string) => (date === 'today' ? requireFixedToday().split('-').reverse().join('/') : date);

const MESSAGE = '[data-testid="confirmation-message"], [data-testid="error-message"], [data-testid="info-message"]';

/** Clicks a button whose outcome is a message, and waits for the message. */
async function clickAndWaitForMessage(buttonTestId: string, outcomes = MESSAGE): Promise<void> {
  await page().click(`[data-testid="${buttonTestId}"]`);
  await page().waitForSelector(outcomes, { timeout: 10000 });
}

// ---------------------------------------------------------------------------
// GUI steps: the "Self-assessment requests" page
// ---------------------------------------------------------------------------

When('I request the self-assessment with deadline {string}', async function (deadline: string) {
  await page().type('[data-testid="self-assessment-deadline-input"]', deadline);
  // The page may already show, as information, that the class has no request: only a confirmation or an error ends it
  await clickAndWaitForMessage('request-self-assessment', '[data-testid="confirmation-message"], [data-testid="error-message"]');
});

When('I send a reminder to the students with pending self-assessment', async function () {
  await clickAndWaitForMessage('send-self-assessment-reminder');
});

Then('I see the self-assessment deadline {string}', async function (deadline: string) {
  expect(await textOf('self-assessment-deadline')).toBe(deadline);
});

/** The columns of the status table, as the scenarios name them, and the test id of their cells. */
const STATUS_COLUMNS: Record<string, string> = {
  status: 'status',
  'goals graded': 'goals-graded',
  'last reminder': 'last-reminder'
};

// Shared with features/self-assessment-status.feature: only the columns the table of the scenario has are checked
Then('I see the self-assessment status:', async function (table: DataTable) {
  await page().waitForSelector('[data-testid="self-assessment-status"]', { timeout: 10000 });
  const expected = table.hashes();
  const shownStudents = await page().$$eval('[data-testid="self-assessment-status"] tbody tr [data-testid="student"]',
    cells => cells.map(cell => cell.textContent?.trim() ?? ''));
  expect(shownStudents).toEqual(expected.map(row => row.student));
  for (const row of expected) {
    const rowSelector = `[data-testid="self-assessment-status-row-${cpfOf(row.student)}"]`;
    for (const [column, value] of Object.entries(row)) {
      if (column === 'student') {
        continue;
      }
      const testId = STATUS_COLUMNS[column];
      if (!testId) {
        throw new Error(`Unknown column "${column}" of the self-assessment status: known columns are student, ${Object.keys(STATUS_COLUMNS).join(', ')}`);
      }
      const shown = await page().$eval(`${rowSelector} [data-testid="${testId}"]`, cell => cell.textContent?.trim() ?? '');
      const wanted = column === 'last reminder' && value !== '' ? shownDate(value) : value;
      expect({ student: row.student, [column]: shown }).toEqual({ student: row.student, [column]: wanted });
    }
  }
});

// ---------------------------------------------------------------------------
// Service steps
// ---------------------------------------------------------------------------

Given('the class {string} has no enrolled students', async function (className: string) {
  await createFreshClass(className);
});

Given('the student {string} received the last reminder of the class {string} on {string}',
  async function (studentName: string, className: string, date: string) {
    const path = `/api/test/classes/${encodeURIComponent(classRef(className).id)}/enrollments/${cpfOf(studentName)}/last-reminder`;
    await apiOk('PUT', path, { date: isoDate(date) });
  });

When('I request the self-assessment of the class {string} with deadline {string}', async function (className: string, deadline: string) {
  rememberResponse(await api('POST', `${classPath(className)}/self-assessment-request`, { deadline: isoDate(deadline) }));
});

When('I request a self-assessment reminder for the class {string}', async function (className: string) {
  rememberResponse(await api('POST', `${classPath(className)}/self-assessment-reminders`));
});

/** The self-assessment request the server keeps for the class, null when none. */
async function storedRequest(className: string): Promise<{ deadline: string; sentDate: string } | null> {
  const classes = await apiOk('GET', '/api/classes');
  const classData = classes.body.find((c: any) => c.id === classRef(className).id);
  if (!classData) {
    throw new Error(`The class "${className}" does not exist`);
  }
  return classData.selfAssessmentRequest;
}

Then('the system stores a self-assessment request of the class {string} with deadline {string}',
  async function (className: string, deadline: string) {
    expect((await storedRequest(className))?.deadline).toBe(isoDate(deadline));
  });

Then('the system stores no self-assessment request of the class {string}', async function (className: string) {
  expect(await storedRequest(className)).toBeNull();
});

/** The emails the server sent in the scenario. */
async function sentEmails(): Promise<{ to: string; subject: string; body: string }[]> {
  return (await apiOk('GET', '/api/test/emails')).body;
}

Then('the system sends the email {string} with deadline {string} only to:',
  async function (subject: string, deadline: string, table: DataTable) {
    const emails = (await sentEmails()).filter(email => email.subject === subject);
    expect(emails.map(email => email.to).sort()).toEqual(table.hashes().map(row => row.email).sort());
    for (const email of emails) {
      expect({ to: email.to, mentionsDeadline: email.body.includes(deadline) }).toEqual({ to: email.to, mentionsDeadline: true });
    }
  });

Then('the system sends no email', async function () {
  expect(await sentEmails()).toEqual([]);
});

Then('the system stores the last reminders of the class {string}:', async function (className: string, table: DataTable) {
  const status = await apiOk('GET', `${classPath(className)}/self-assessment-status`);
  const stored = Object.fromEntries(status.body.students.map((s: any) => [s.student.cpf, s.lastReminder]));
  for (const row of table.hashes()) {
    const expected = row['last reminder'] === '' ? null : scenarioDateToIso(row['last reminder']);
    expect({ student: row.student, lastReminder: stored[cpfOf(row.student)] }).toEqual({ student: row.student, lastReminder: expected });
  }
});
