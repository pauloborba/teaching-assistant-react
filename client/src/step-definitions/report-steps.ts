import { Given, When, Then, Before, After, DataTable, IWorld, setDefaultTimeout } from '@cucumber/cucumber';
import { Page } from 'puppeteer';
import expect from 'expect';
import { StudentEntry, StudentStatus, STATUS_LABELS } from '../types/Report';
import {
  ReportGuiSession, parseClassName, reportButton, REPORT_MODAL, STUDENT_ROWS,
  STUDENT_TABLE, STATUS_TABLE, GOAL_TABLE, FILTER, THRESHOLD
} from '../test-support/report-gui-support';

setDefaultTimeout(30 * 1000);

// Extend the existing World without replacing the other features' World or hooks.
interface ReportWorld extends IWorld {
  reportGui?: ReportGuiSession;
}

function gui(world: ReportWorld): ReportGuiSession {
  if (!world.reportGui) throw new Error('Report GUI scenario has no test session');
  return world.reportGui;
}

const statusOfLabel = (label: string): StudentStatus => {
  const entry = Object.entries(STATUS_LABELS).find(([, text]) => text === label);
  if (!entry) throw new Error(`Unknown academic status: ${label}`);
  return entry[0] as StudentStatus;
};

type ReportView = 'table' | 'bar' | 'pie';
function viewOfLabel(label: string): ReportView {
  const view = label.toLowerCase().replace(' chart', '');
  if (view !== 'table' && view !== 'bar' && view !== 'pie') throw new Error(`Unknown report view: ${label}`);
  return view;
}
const viewButton = (view: ReportView) => `${REPORT_MODAL} [data-testid="report-view-${view}"]`;
const chartSelector = (view: 'bar' | 'pie') => `${REPORT_MODAL} [data-testid="status-chart-${view}"]`;

async function waitForView(page: Page, view: ReportView): Promise<void> {
  await page.waitForFunction(selector => document.querySelector(selector)?.getAttribute('aria-pressed') === 'true', {}, viewButton(view));
  await page.waitForSelector(view === 'table' ? STATUS_TABLE : chartSelector(view), { visible: true });
}

async function selectView(page: Page, view: ReportView): Promise<void> {
  await page.waitForSelector(viewButton(view), { visible: true });
  await page.click(viewButton(view));
  // A valid selection may deliberately show no chart (incomplete distribution).
  await page.waitForFunction(selector => document.querySelector(selector)?.getAttribute('aria-pressed') === 'true', {}, viewButton(view));
}

async function selectFilter(page: Page, label: string): Promise<void> {
  await page.waitForSelector(FILTER, { visible: true });
  const value = await page.$eval(FILTER, (element, text) =>
    Array.from((element as HTMLSelectElement).options).find(option => option.textContent?.trim() === text)?.value, label);
  if (value === undefined) throw new Error(`No filter with label "${label}"`);
  await page.select(FILTER, value);
  await page.waitForFunction((selector, expected) => (document.querySelector(selector) as HTMLSelectElement | null)?.value === expected, {}, FILTER, value);
}

async function enterThreshold(page: Page, text: string): Promise<void> {
  await page.waitForSelector(THRESHOLD, { visible: true });
  // Use real keyboard input, including deletion, so React sees the same events as a user.
  await page.click(THRESHOLD);
  const modifier = process.platform === 'darwin' ? 'Meta' : 'Control';
  await page.keyboard.down(modifier);
  try {
    await page.keyboard.press('A');
  } finally {
    await page.keyboard.up(modifier);
  }
  await page.keyboard.press('Backspace');
  if (text !== '') await page.keyboard.type(text);
  expect(await page.$eval(THRESHOLD, element => (element as HTMLInputElement).value)).toBe(text);
}

async function readRows(page: Page, selector: string): Promise<string[][]> {
  return page.$$eval(selector, rows => rows.map(row => Array.from(row.querySelectorAll('td')).map(td => (td.textContent ?? '').trim())));
}

function expectSameRows(actual: string[][], expected: string[][]): void {
  const order = (a: string[], b: string[]) => JSON.stringify(a).localeCompare(JSON.stringify(b));
  expect([...actual].sort(order)).toEqual([...expected].sort(order));
}

async function sectionText(page: Page, heading: string): Promise<string> {
  return page.$$eval(`${REPORT_MODAL} .report-section`, (sections, title) => {
    const section = sections.find(s => s.querySelector('h4')?.textContent?.trim() === title);
    if (!section) throw new Error(`Missing report section: ${title}`);
    return (section as HTMLElement).innerText;
  }, heading);
}

async function expectSectionMessage(page: Page, heading: string, message: string): Promise<void> {
  await page.waitForFunction((modal, title, text) => Array.from(document.querySelectorAll(`${modal} .report-section`)).some(section =>
    section.querySelector('h4')?.textContent?.trim() === title && (section as HTMLElement).innerText.includes(text)), {}, REPORT_MODAL, heading, message);
  expect(await sectionText(page, heading)).toContain(message);
}

/* ------------------------------- hooks -------------------------------- */

Before({ tags: '@report-gui' }, async function (this: ReportWorld) {
  this.reportGui = new ReportGuiSession();
  await this.reportGui.start();
});

After({ tags: '@report-gui' }, async function (this: ReportWorld, { result }) {
  try {
    // Evidence for a failing browser test in the Cucumber HTML/JSON reports.
    if (result?.status === 'FAILED' && this.reportGui?.page) {
      try {
        const screenshot = await this.reportGui.page.screenshot({ type: 'png' });
        await this.attach(Buffer.from(screenshot), 'image/png');
      } catch (error) {
        console.warn('Could not capture the failed report scenario:', error);
      }
    }
  } finally {
    try {
      await this.reportGui?.close();
    } finally {
      this.reportGui = undefined;
    }
  }
});

/* -------------------------------- Given -------------------------------- */

Given('the class {string} has the following students and academic statuses:', function (this: ReportWorld, className: string, table: DataTable) {
  const students: StudentEntry[] = table.hashes().map((row, index) => ({
    studentId: String(90000000000 + index), name: row.student,
    finalGrade: Number(row['final grade']), status: statusOfLabel(row.status)
  }));
  gui(this).addReport(className, students);
});

Given('the class {string} has no student grades recorded in the system', function (this: ReportWorld, className: string) {
  gui(this).addUngradedClass(className);
});

Given('the class {string} has the following performance metrics by goal:', function (this: ReportWorld, className: string, table: DataTable) {
  gui(this).reportFor(className).evaluationPerformance = table.hashes().map(row => ({
    goal: row.goal, averageGrade: Number(row.average),
    gradeDistribution: { MANA: Number(row.MANA), MPA: Number(row.MPA), MA: Number(row.MA) },
    evaluatedStudents: Number(row['evaluated students'])
  }));
});

Given('the class {string} has no performance metrics by goal available', function (this: ReportWorld, className: string) {
  gui(this).reportFor(className).evaluationPerformance = [];
});

Given('the report for class {string} indicates {int} enrolled students', function (this: ReportWorld, className: string, count: number) {
  gui(this).reportFor(className).totalEnrolled = count;
});

Given('the performance report for class {string} is not immediately available', function (this: ReportWorld, className: string) {
  gui(this).holdReport(className);
});

Given('I am at the {string} page', async function (this: ReportWorld, pageName: string) {
  await gui(this).openPage(pageName);
});

Given('I am viewing the performance report for class {string} as a {string}', async function (this: ReportWorld, className: string, viewLabel: string) {
  const session = gui(this);
  await session.clickReport(className);
  const view = viewOfLabel(viewLabel);
  await selectView(session.page, view);
  await waitForView(session.page, view);
});

Given('I have selected the student filter {string}', async function (this: ReportWorld, label: string) {
  await selectFilter(gui(this).page, label);
});

Given('I have entered {string} as the grade threshold', async function (this: ReportWorld, threshold: string) {
  await enterThreshold(gui(this).page, threshold);
});

/* --------------------------------- When --------------------------------- */

When('I view the performance report for class {string}', async function (this: ReportWorld, className: string) {
  await gui(this).clickReport(className);
});

When('I request to view the performance report as a {string}', async function (this: ReportWorld, viewLabel: string) {
  await selectView(gui(this).page, viewOfLabel(viewLabel));
});

When('I filter the students by {string}', async function (this: ReportWorld, label: string) {
  await selectFilter(gui(this).page, label);
});

When('I enter {string} as the grade threshold', async function (this: ReportWorld, threshold: string) {
  await enterThreshold(gui(this).page, threshold);
});

When('I clear the grade threshold', async function (this: ReportWorld) {
  await enterThreshold(gui(this).page, '');
});

When('I close the performance report using {string}', async function (this: ReportWorld, method: string) {
  const { page } = gui(this);
  if (method === 'Close button') await page.click(`${REPORT_MODAL} .report-close-btn`);
  else if (method === 'Escape') await page.keyboard.press('Escape');
  else throw new Error(`Unknown close method: ${method}`);
});

When('the requested performance report becomes available', async function (this: ReportWorld) {
  await gui(this).releaseReport();
});

/* --------------------------------- Then --------------------------------- */

Then('I should see the performance report for class {string}', async function (this: ReportWorld, className: string) {
  const { page } = gui(this);
  const { topic, year, semester } = parseClassName(className);
  await page.waitForSelector(`${REPORT_MODAL} .report-summary`, { visible: true });
  expect(await page.$eval(`${REPORT_MODAL} h3`, el => el.textContent?.trim())).toBe(`Report of ${topic} (${year}.${semester})`);
});

Then('the report should display the students by status:', async function (this: ReportWorld, table: DataTable) {
  const { page } = gui(this);
  await page.waitForSelector(STATUS_TABLE, { visible: true });
  expectSameRows(await readRows(page, `${STATUS_TABLE} tbody tr`), table.hashes().map(row => [row.status, row.students, row.percentage]));
});

Then('the report should list the students with their final grades and statuses:', async function (this: ReportWorld, table: DataTable) {
  const { page } = gui(this);
  await page.waitForSelector(STUDENT_TABLE, { visible: true });
  expectSameRows(await readRows(page, STUDENT_ROWS), table.hashes().map(row => [row.student, row['final grade'], row.status]));
});

Then('I should see the error message {string}', async function (this: ReportWorld, message: string) {
  const { page } = gui(this);
  await page.waitForSelector('[data-testid="error-message"]', { visible: true });
  expect(await page.$eval('[data-testid="error-message"]', el => (el as HTMLElement).innerText)).toContain(message);
});

Then('I do not see the performance report for class {string}', async function (this: ReportWorld, className: string) {
  const { page } = gui(this);
  const { topic, year, semester } = parseClassName(className);
  await page.waitForSelector(REPORT_MODAL, { hidden: true });
  expect(await page.$eval('body', el => (el as HTMLElement).innerText)).not.toContain(`Report of ${topic} (${year}.${semester})`);
});

Then('I should see the performance report displayed as a {string}', async function (this: ReportWorld, viewLabel: string) {
  const { page } = gui(this);
  const view = viewOfLabel(viewLabel);
  await waitForView(page, view);
  for (const other of ['table', 'bar', 'pie'] as const) {
    if (other === view) continue;
    expect(await page.$(other === 'table' ? STATUS_TABLE : chartSelector(other))).toBeNull();
    expect(await page.$eval(viewButton(other), el => el.getAttribute('aria-pressed'))).toBe('false');
  }
});

Then('the chart should represent the students by status as:', async function (this: ReportWorld, table: DataTable) {
  const { page } = gui(this);
  const rows = table.hashes();
  const total = rows.reduce((sum, row) => sum + Number(row.students), 0);
  expect(total).toBeGreaterThan(0);
  const isBar = (await page.$(chartSelector('bar'))) !== null;
  const selector = chartSelector(isBar ? 'bar' : 'pie');
  await page.waitForSelector(selector, { visible: true });
  const segments = await page.$$eval(`${selector} [data-testid^="chart-segment-"]`, els => els.map(el => ({
    id: el.getAttribute('data-testid'), tag: el.tagName.toLowerCase(), path: el.getAttribute('d'),
    count: el.getAttribute('data-count'), percentage: el.getAttribute('data-percentage'),
    height: Number(el.getAttribute('height')), y: Number(el.getAttribute('y')), radius: Number(el.getAttribute('r')),
    label: el.parentElement?.querySelector('text')?.textContent?.trim(),
    statusLabel: (() => {
      const text = el.parentElement?.querySelectorAll('text')[1];
      if (!text) return undefined;
      const spans = Array.from(text.querySelectorAll('tspan'));
      return spans.length ? spans.map(span => span.textContent?.trim()).join(' ') : text.textContent?.trim();
    })()
  })));
  // A zero-size pie category has a legend entry but no geometric slice.
  const drawn = isBar ? rows : rows.filter(row => Number(row.students) > 0);
  expect(segments.map(s => s.id).sort()).toEqual(drawn.map(row => `chart-segment-${statusOfLabel(row.status)}`).sort());

  // Derive the scale from the rendered axis, not a constant imported from the component.
  const ticks = isBar ? await page.$$eval(`${selector} line`, lines => lines.map(line => ({
    y: Number(line.getAttribute('y1')), label: line.parentElement?.querySelector('text')?.textContent?.trim()
  }))) : [];
  const baseline = Math.max(...ticks.map(tick => tick.y));
  const plotHeight = baseline - Math.min(...ticks.map(tick => tick.y));
  if (isBar) {
    expect(ticks.map(tick => tick.label).sort()).toEqual(['0%', '25%', '50%', '75%', '100%'].sort());
    expect(plotHeight).toBeGreaterThan(0);
    for (const tick of ticks) expect((baseline - tick.y) / plotHeight).toBeCloseTo(parseFloat(tick.label!) / 100, 4);
  }
  const arcs = new Map<string, { cx: number; cy: number; sx: number; sy: number; ex: number; ey: number; radius: number }>();

  for (const row of drawn) {
    const segment = segments.find(s => s.id === `chart-segment-${statusOfLabel(row.status)}`)!;
    expect(segment.count).toBe(row.students);
    expect(segment.percentage).toBe(row.percentage);
    const expectedShare = Number(row.students) / total;
    if (isBar) {
      expect(segment.tag).toBe('rect');
      expect(segment.label).toBe(`${row.students} (${row.percentage})`);
      expect(segment.statusLabel).toBe(row.status);
      expect(segment.height / plotHeight).toBeCloseTo(expectedShare, 4);
      expect(segment.y + segment.height).toBeCloseTo(baseline, 4);
    } else if (segment.tag === 'circle') {
      expect(expectedShare).toBe(1);
      expect(segment.radius).toBeGreaterThan(0);
    } else {
      expect(segment.tag).toBe('path');
      // Inspect the angle and arc flag of the actual SVG slice.
      const number = '([-+\\d.eE]+)';
      const match = new RegExp(`^M ${number} ${number} L ${number} ${number} A ${number} ${number} 0 ([01]) 1 ${number} ${number} Z$`).exec(segment.path ?? '');
      expect(match).not.toBeNull();
      const [cx, cy, sx, sy, rx, ry, flag, ex, ey] = match!.slice(1).map(Number);
      const sweep = (Math.atan2(ey - cy, ex - cx) - Math.atan2(sy - cy, sx - cx) + 2 * Math.PI) % (2 * Math.PI);
      expect(sweep / (2 * Math.PI)).toBeCloseTo(expectedShare, 4);
      expect(flag).toBe(expectedShare > 0.5 ? 1 : 0);
      expect(rx).toBeGreaterThan(0);
      expect(ry).toBeCloseTo(rx, 4);
      expect(Math.hypot(sx - cx, sy - cy)).toBeCloseTo(rx, 4);
      expect(Math.hypot(ex - cx, ey - cy)).toBeCloseTo(rx, 4);
      arcs.set(segment.id!, { cx, cy, sx, sy, ex, ey, radius: rx });
    }
  }
  if (!isBar) {
    // A pie is a contiguous partition: no overlapping or disconnected slices.
    if (arcs.size > 0) {
      const ordered = segments.map(segment => arcs.get(segment.id!)!);
      ordered.forEach((arc, index) => {
        const next = ordered[(index + 1) % ordered.length];
        expect(arc.cx).toBeCloseTo(next.cx, 4);
        expect(arc.cy).toBeCloseTo(next.cy, 4);
        expect(arc.radius).toBeCloseTo(next.radius, 4);
        expect(arc.ex).toBeCloseTo(next.sx, 4);
        expect(arc.ey).toBeCloseTo(next.sy, 4);
      });
    }
    const legend = await page.$$eval(`${REPORT_MODAL} .report-chart-legend li`, items => items.map(item => (item.textContent ?? '').trim()));
    expect(legend.sort()).toEqual(rows.map(row => `${row.status}: ${row.students} (${row.percentage})`).sort());
  }
});

Then('the report summary should show {int} enrolled students', async function (this: ReportWorld, count: number) {
  const { page } = gui(this);
  await page.waitForSelector(`${REPORT_MODAL} .report-summary`, { visible: true });
  expect(await page.$eval(`${REPORT_MODAL} .report-summary`, el => (el as HTMLElement).innerText.trim())).toBe(`Enrolled Students: ${count}`);
});

Then('the class average should not be displayed in the report summary', async function (this: ReportWorld) {
  expect(await gui(this).page.$eval(`${REPORT_MODAL} .report-summary`, el => (el as HTMLElement).innerText)).not.toContain('Class Average');
});

Then('the student table should display the class average {float} as its first row', async function (this: ReportWorld, average: number) {
  const { page } = gui(this);
  await page.waitForSelector(STUDENT_TABLE, { visible: true });
  const rows = await readRows(page, `${STUDENT_TABLE} tbody tr`);
  expect(rows[0]).toEqual(['Class Average', average.toFixed(1), '']);
  expect(rows.filter(row => row[0] === 'Class Average')).toHaveLength(1);
});

Then('the class average row should be visually highlighted', async function (this: ReportWorld) {
  const colors = await gui(this).page.$eval(STUDENT_TABLE, table => {
    const average = table.querySelector('tbody tr:first-child td')!;
    const student = table.querySelector('[data-testid="report-student-row"] td')!;
    return { averageBackground: getComputedStyle(average).backgroundColor, studentBackground: getComputedStyle(student).backgroundColor,
      weight: Number(getComputedStyle(average).fontWeight) };
  });
  expect(colors.averageBackground).not.toBe(colors.studentBackground);
  expect(colors.weight).toBeGreaterThanOrEqual(600);
});

Then('the report should show its generation date and time as {string}', async function (this: ReportWorld, date: string) {
  const { page } = gui(this);
  await page.waitForSelector(`${REPORT_MODAL} .report-footer`, { visible: true });
  const expected = await page.evaluate(value => new Date(value).toLocaleString(), date);
  expect(await page.$eval(`${REPORT_MODAL} .report-footer`, el => (el as HTMLElement).innerText.trim())).toBe(`Generated at ${expected}`);
});

Then('the student filter should be {string}', async function (this: ReportWorld, label: string) {
  expect(await gui(this).page.$eval(FILTER, el => (el as HTMLSelectElement).selectedOptions[0]?.textContent?.trim())).toBe(label);
});

Then('the student list should show {int} of {int} students', async function (this: ReportWorld, shown: number, total: number) {
  const { page } = gui(this);
  expect(await page.$eval(`${REPORT_MODAL} .report-filter-count`, el => (el as HTMLElement).innerText.trim())).toBe(`Showing ${shown} of ${total}`);
  expect(await page.$$(STUDENT_ROWS)).toHaveLength(shown);
});

Then('the student list should contain exactly {string}', async function (this: ReportWorld, names: string) {
  const expected = names ? names.split(',').map(name => name.trim()) : [];
  const actual = (await readRows(gui(this).page, STUDENT_ROWS)).map(row => row[0]);
  expect(actual.sort()).toEqual(expected.sort());
});

Then('the report should display the performance by goal:', async function (this: ReportWorld, table: DataTable) {
  const { page } = gui(this);
  await page.waitForSelector(GOAL_TABLE, { visible: true });
  expect(await page.$$eval(`${GOAL_TABLE} th`, cells => cells.map(cell => cell.textContent?.trim()))).toEqual(
    ['Goal', 'Average', 'Grade Distribution', 'Evaluated Students', 'MANA', 'MPA', 'MA']);
  expectSameRows(await readRows(page, `${GOAL_TABLE} tbody tr`), table.hashes().map(row =>
    [row.goal, row.average, row.MANA, row.MPA, row.MA, row['evaluated students']]));
});

Then('the performance by goal section should show {string}', async function (this: ReportWorld, message: string) {
  await expectSectionMessage(gui(this).page, 'Performance by Goal', message);
});

Then('no performance by goal table should be displayed', async function (this: ReportWorld) {
  expect(await gui(this).page.$(GOAL_TABLE)).toBeNull();
});

Then('the status table should not be displayed', async function (this: ReportWorld) {
  expect(await gui(this).page.$(STATUS_TABLE)).toBeNull();
});

Then('the students section should show {string}', async function (this: ReportWorld, message: string) {
  await expectSectionMessage(gui(this).page, 'Students', message);
});

Then('no student rows should be displayed', async function (this: ReportWorld) {
  expect(await gui(this).page.$$(STUDENT_ROWS)).toHaveLength(0);
});

Then('the grade threshold should be empty', async function (this: ReportWorld) {
  expect(await gui(this).page.$eval(THRESHOLD, el => (el as HTMLInputElement).value)).toBe('');
});

Then('the threshold validation message should not be displayed', async function (this: ReportWorld) {
  expect(await gui(this).page.$(`${REPORT_MODAL} #report-threshold-error`)).toBeNull();
});

Then('the grade threshold field should not be displayed', async function (this: ReportWorld) {
  expect(await gui(this).page.$(THRESHOLD)).toBeNull();
});

Then('I should remain at the {string} page', async function (this: ReportWorld, name: string) {
  const { page } = gui(this);
  expect(await page.$eval(`[data-testid="${name.toLowerCase()}-tab"]`, el => el.classList.contains('active'))).toBe(true);
  if (name === 'Classes') await page.waitForSelector('.classes-container', { visible: true });
});

Then('the Report button for class {string} should have focus', async function (this: ReportWorld, className: string) {
  const { page } = gui(this);
  await page.waitForFunction(selector => document.activeElement === document.querySelector(selector), {}, reportButton(className));
  expect(await page.$eval(reportButton(className), el => document.activeElement === el)).toBe(true);
});

Then('the report should show {string}', async function (this: ReportWorld, message: string) {
  const { page } = gui(this);
  await page.waitForSelector(`${REPORT_MODAL} .report-loading`, { visible: true });
  expect(await page.$eval(`${REPORT_MODAL} .report-loading`, el => (el as HTMLElement).innerText.trim())).toBe(message);
});

Then('no report summary should be displayed', async function (this: ReportWorld) {
  expect(await gui(this).page.$(`${REPORT_MODAL} .report-summary`)).toBeNull();
});

Then('the loading message should no longer be displayed', async function (this: ReportWorld) {
  expect(await gui(this).page.$(`${REPORT_MODAL} .report-loading`)).toBeNull();
});

Then('the status section should show {string}', async function (this: ReportWorld, message: string) {
  await expectSectionMessage(gui(this).page, 'Students by Status', message);
});

Then('no pie chart should be displayed', async function (this: ReportWorld) {
  const { page } = gui(this);
  expect(await page.$(chartSelector('pie'))).toBeNull();
  expect(await page.$eval(viewButton('pie'), el => el.getAttribute('aria-pressed'))).toBe('true');
});
