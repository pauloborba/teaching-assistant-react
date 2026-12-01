import { After, Before, DataTable, Given, IWorld, Then, When } from '@cucumber/cucumber';
import expect from 'expect';
import { existsSync } from 'fs';
import { Server } from 'http';
import { resolve } from 'path';
import { Browser, HTTPResponse, Page, launch } from 'puppeteer';
import {
  FILTER, GOAL_TABLE, REPORT_MODAL, STATUS_TABLE, STUDENT_ROWS, STUDENT_TABLE,
  parseClassName, reportButton
} from '../test-support/report-gui-support';

type Row = Record<string, string>;
interface RealSession {
  addClass(id: string, rows?: Row[]): void;
  setGrades(id: string, rows: Row[]): void;
  snapshot(): string;
  startBrowserServer(buildDirectory: string): Promise<{ server: Server; url: string }>;
}
interface E2EWorld extends IWorld {
  reportE2E?: RealSession;
  browser?: Browser;
  page?: Page;
  server?: Server;
  origin?: string;
  response?: HTTPResponse;
  beforeReport?: string;
  changedByReport?: boolean;
}
const ERROR = '[data-testid="error-message"]';
const PIE = `${REPORT_MODAL} [data-testid="status-chart-pie"]`;
const FOOTER = `${REPORT_MODAL} .report-footer`;
const idOf = (name: string): string => parseClassName(name).id;
function session(world: E2EWorld): RealSession {
  if (!world.reportE2E) throw new Error('Missing integrated report session');
  return world.reportE2E;
}
function browserPage(world: E2EWorld): Page {
  if (!world.page) throw new Error('Missing integrated report browser');
  return world.page;
}
function responseOf(world: E2EWorld): HTTPResponse {
  if (!world.response) throw new Error('No integrated report response received');
  return world.response;
}
async function rows(page: Page, selector: string): Promise<string[][]> {
  return page.$$eval(selector, elements => elements.map(row => Array.from(row.querySelectorAll('td'))
    .map(cell => (cell.textContent ?? '').trim())));
}
function sameRows(actual: string[][], table: DataTable): void {
  const order = (a: string[], b: string[]) => JSON.stringify(a).localeCompare(JSON.stringify(b));
  expect(actual.slice().sort(order)).toEqual(table.rows().sort(order));
}
async function textOf(page: Page, selector: string): Promise<string> {
  return page.$eval(selector, element => (element.textContent ?? '').trim());
}
async function startBrowser(world: E2EWorld): Promise<Page> {
  if (world.page) return world.page;
  // A production build with a relative API URL is served by the real API.
  // No request interception or replacement of report responses is installed.
  const { server, url } = await session(world).startBrowserServer(resolve(__dirname, '../../build-report-e2e'));
  world.server = server;
  world.origin = url;
  const windowsChrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const executablePath = process.env.CHROME_PATH || (existsSync(windowsChrome) ? windowsChrome : undefined);
  world.browser = await launch({ headless: process.env.REPORT_HEADLESS !== 'false',
    ...(executablePath ? { executablePath } : {}) });
  world.page = await world.browser.newPage();
  world.page.setDefaultTimeout(10000);
  await world.page.setViewport({ width: 1280, height: 720 });
  await world.page.goto(url, { waitUntil: 'domcontentloaded' });
  return world.page;
}

Before({ tags: '@report-e2e' }, function (this: E2EWorld) {
  // Keep the server compiler and dependencies out of the React build graph.
  const { ReportServiceSession } = require('../../../server/src/__tests__/support/reportServiceSession') as {
    ReportServiceSession: new () => RealSession;
  };
  this.reportE2E = new ReportServiceSession();
});

After({ tags: '@report-e2e' }, async function (this: E2EWorld, { result }) {
  try {
    if (result?.status === 'FAILED' && this.page) {
      try {
        await this.attach(Buffer.from(await this.page.screenshot({ type: 'png' })), 'image/png');
      } catch (error) {
        console.warn('Could not capture the failed integrated report:', error);
      }
    }
  } finally {
    try {
      await this.browser?.close();
    } finally {
      const server = this.server;
      if (server) await new Promise<void>((done, fail) => {
        server.close(error => error ? fail(error) : done());
        // Release any remaining HTTP keep-alive connections after closing the browser.
        server.closeAllConnections?.();
      });
    }
  }
});

Given('the integrated report has class {string} with these enrollments:', function (this: E2EWorld, name: string, table: DataTable) {
  session(this).addClass(idOf(name), table.hashes());
});
Given('the integrated report has these grades for class {string}:', function (this: E2EWorld, name: string, table: DataTable) {
  session(this).setGrades(idOf(name), table.hashes());
});
When('I open the integrated report for class {string}', async function (this: E2EWorld, name: string) {
  const page = await startBrowser(this);
  await page.waitForSelector('[data-testid="classes-tab"]', { visible: true });
  await page.click('[data-testid="classes-tab"]');
  const button = reportButton(name);
  await page.waitForSelector(button, { visible: true });
  this.beforeReport = session(this).snapshot();
  const url = `${this.origin}/api/classes/${encodeURIComponent(idOf(name))}/report`;
  const [response] = await Promise.all([
    page.waitForResponse(r => r.url() === url && r.request().method() === 'GET'),
    page.click(button)
  ]);
  this.response = response;
  this.changedByReport = this.changedByReport || this.beforeReport !== session(this).snapshot();
});
Then('the integrated report request should return {int}', async function (this: E2EWorld, status: number) {
  expect(responseOf(this).status()).toBe(status);
  expect(responseOf(this).headers()['content-type']).toMatch(/^application\/json\b/i);
  if (status === 200) await browserPage(this).waitForSelector(FOOTER, { visible: true });
});
Then('the integrated report should display {int} enrolled students and class average {string} in the first student row', async function (this: E2EWorld, count: number, average: string) {
  const page = browserPage(this);
  await page.waitForSelector(STUDENT_TABLE, { visible: true });
  expect(await textOf(page, `${REPORT_MODAL} .report-summary`)).toBe(`Enrolled Students: ${count}`);
  const allRows = await rows(page, `${STUDENT_TABLE} tbody tr`);
  expect(allRows[0]).toEqual(['Class Average', average, '']);
  expect(allRows.filter(row => row[0] === 'Class Average')).toHaveLength(1);
  expect(await page.$eval(`${STUDENT_TABLE} tbody tr:first-child`, row => row.classList.contains('report-average-row'))).toBe(true);
});
Then('the integrated status table should contain exactly:', async function (this: E2EWorld, table: DataTable) {
  sameRows(await rows(browserPage(this), `${STATUS_TABLE} tbody tr`), table);
});
Then('the integrated goal table should contain exactly:', async function (this: E2EWorld, table: DataTable) {
  sameRows(await rows(browserPage(this), `${GOAL_TABLE} tbody tr`), table);
});
Then('the integrated goal table should include the row {string} with average {string}, MANA {int}, MPA {int}, MA {int} and {int} evaluated students', async function (this: E2EWorld, goal: string, average: string, mana: number, mpa: number, ma: number, count: number) {
  expect((await rows(browserPage(this), `${GOAL_TABLE} tbody tr`)).filter(row => row[0] === goal))
    .toEqual([[goal, average, String(mana), String(mpa), String(ma), String(count)]]);
});
Then('the integrated student list should contain exactly:', async function (this: E2EWorld, table: DataTable) {
  sameRows(await rows(browserPage(this), STUDENT_ROWS), table);
});
Then('the integrated report should display the generation time returned by the server', async function (this: E2EWorld) {
  // Here the oracle is the transport contract: the same timestamp must reach
  // the UI and be formatted in the browser's locale. Academic values are
  // checked independently using the concrete values in the feature file.
  const body = await responseOf(this).json() as { generatedAt: string };
  expect(typeof body.generatedAt).toBe('string');
  expect(Number.isFinite(Date.parse(body.generatedAt))).toBe(true);
  const page = browserPage(this);
  const expected = await page.evaluate(value => `Generated at ${new Date(value).toLocaleString()}`, body.generatedAt);
  expect(await textOf(page, FOOTER)).toBe(expected);
});
When('I select the integrated report view {string}', async function (this: E2EWorld, view: string) {
  if (!['table', 'bar', 'pie'].includes(view)) throw new Error(`Unknown report view: ${view}`);
  const page = browserPage(this);
  const selector = `${REPORT_MODAL} [data-testid="report-view-${view}"]`;
  await page.click(selector);
  await page.waitForFunction(s => document.querySelector(s)?.getAttribute('aria-pressed') === 'true', {}, selector);
});
Then('the integrated pie chart should contain exactly:', async function (this: E2EWorld, table: DataTable) {
  const page = browserPage(this);
  await page.waitForSelector(PIE, { visible: true });
  const actual = await page.$$eval(`${PIE} [data-count]`, elements => elements.map(element => [
    (element.getAttribute('data-testid') ?? '').replace('chart-segment-', ''),
    element.getAttribute('data-count') ?? '', element.getAttribute('data-percentage') ?? ''
  ]));
  sameRows(actual, table);
});
Then('the integrated pie chart should be unavailable with the message {string}', async function (this: E2EWorld, message: string) {
  const page = browserPage(this);
  expect(await page.$(PIE)).toBeNull();
  expect(await textOf(page, `${REPORT_MODAL} .report-distribution-note`)).toBe(message);
});
When('I select the integrated student filter {string}', async function (this: E2EWorld, label: string) {
  const page = browserPage(this);
  const value = await page.$eval(FILTER, (element, text) => Array.from((element as HTMLSelectElement).options)
    .find(option => option.textContent?.trim() === text)?.value, label);
  if (value === undefined) throw new Error(`Unknown filter: ${label}`);
  await page.select(FILTER, value);
  await page.waitForFunction((selector, expected) => (document.querySelector(selector) as HTMLSelectElement)?.value === expected, {}, FILTER, value);
});
Then('the integrated filter count should be {string}', async function (this: E2EWorld, count: string) {
  expect(await textOf(browserPage(this), `${REPORT_MODAL} .report-filter-count`)).toBe(count);
});
Then('the integrated report should be closed with the error {string}', async function (this: E2EWorld, message: string) {
  const page = browserPage(this);
  await page.waitForSelector(REPORT_MODAL, { hidden: true });
  await page.waitForSelector(ERROR, { visible: true });
  expect(await textOf(page, ERROR)).toBe(`Error: ${message}`);
});
Then('the integrated report should have no visible error', async function (this: E2EWorld) {
  expect(await browserPage(this).$(ERROR)).toBeNull();
});
Then('the integrated report queries should not have changed the stored academic data', function (this: E2EWorld) {
  expect(this.changedByReport).toBe(false);
  expect(session(this).snapshot()).toBe(this.beforeReport);
});
When('I close the integrated report', async function (this: E2EWorld) {
  const page = browserPage(this);
  await page.click(`${REPORT_MODAL} [aria-label="Close report"]`);
  await page.waitForSelector(REPORT_MODAL, { hidden: true });
});
When('I change the evaluation of {string} in {string} to {string} in class {string} through the application', async function (this: E2EWorld, student: string, goal: string, grade: string, name: string) {
  const page = browserPage(this);
  const id = idOf(name);
  await page.click('[data-testid="evaluations-tab"]');
  await page.waitForFunction(classId => Array.from(document.querySelectorAll('#classSelect option'))
    .some(option => (option as HTMLOptionElement).value === classId), {}, id);
  await page.select('#classSelect', id);
  await page.waitForSelector('.evaluation-table tbody tr', { visible: true });
  const cell = await page.evaluate((studentName, goalName) => {
    const table = document.querySelector('.evaluation-table');
    if (!table) throw new Error('Missing evaluation table');
    const column = Array.from(table.querySelectorAll('thead th')).findIndex(th => th.textContent?.trim() === goalName);
    const row = Array.from(table.querySelectorAll('tbody tr')).findIndex(tr => tr.querySelector('td')?.textContent?.trim() === studentName);
    if (column < 1 || row < 0) throw new Error('Missing student or goal in evaluation table');
    return `.evaluation-table tbody tr:nth-child(${row + 1}) td:nth-child(${column + 1}) select`;
  }, student, goal);
  await page.waitForSelector(cell, { visible: true });
  const prefix = `${this.origin}/api/classes/${encodeURIComponent(id)}/enrollments/`;
  const [put, reload] = await Promise.all([
    page.waitForResponse(r => r.request().method() === 'PUT' && r.url().startsWith(prefix) && r.url().endsWith('/evaluation')),
    page.waitForResponse(r => r.request().method() === 'GET' && r.url() === `${this.origin}/api/classes`),
    page.select(cell, grade)
  ]);
  expect(put.status()).toBe(200);
  expect(JSON.parse(put.request().postData() ?? '{}')).toEqual({ goal, grade });
  expect(reload.status()).toBe(200);
  await page.waitForFunction((selector, expected) => (document.querySelector(selector) as HTMLSelectElement | null)?.value === expected, {}, cell, grade);
});
