import { When, Then, DataTable } from '@cucumber/cucumber';
import expect from 'expect';
import { api, classPath, cpfOf, rememberResponse, requireLastResponse } from './support/api';
import { page, textOf } from './support/browser';

/**
 * Steps of the self-assessment status feature
 * (features/self-assessment-status.feature): the professor sees which
 * students have completed the self-assessment. The table of the status on the
 * page is checked by "I see the self-assessment status:", shared with the
 * request feature (self-assessment-request-steps.ts); the steps that only set
 * the scene are in class-setup-steps.ts.
 */

// ---------------------------------------------------------------------------
// GUI steps: the "Self-assessment requests" page
// ---------------------------------------------------------------------------

When('I filter the students by the status {string}', async function (status: string) {
  await page().select('[data-testid="self-assessment-status-filter"]', status);
});

Then('I see {string} of {string} students with the self-assessment completed', async function (completed: string, total: string) {
  expect({ completed: await textOf('completed-count'), total: await textOf('student-count') }).toEqual({ completed, total });
});

// ---------------------------------------------------------------------------
// Service steps
// ---------------------------------------------------------------------------

When('I request the self-assessment status of the class {string}', async function (className: string) {
  rememberResponse(await api('GET', `${classPath(className)}/self-assessment-status`));
});

Then('the system returns the self-assessment status:', async function (table: DataTable) {
  const response = requireLastResponse();
  expect(response.status).toBe(200);
  const returned = response.body.students.map((s: any) => ({
    cpf: s.student.cpf, status: s.status, goalsGraded: s.goalsGraded
  }));
  expect(returned).toEqual(table.hashes().map(row => ({
    cpf: cpfOf(row.student), status: row.status, goalsGraded: Number(row['goals graded'])
  })));
});
