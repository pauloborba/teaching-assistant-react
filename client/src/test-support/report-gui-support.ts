import { existsSync } from 'fs';
import { Browser, HTTPRequest, Page, launch } from 'puppeteer';
import { Class } from '../types/Class';
import { EVALUATION_GOALS } from '../types/Evaluation';
import { ReportData, StudentEntry } from '../types/Report';
import { Student } from '../types/Student';

export const REPORT_DATE = '2026-11-20T14:30:00.000Z';
export const NO_GRADES_MESSAGE = 'Relatório de desempenho indisponível para turmas sem notas registradas';
export const REPORT_MODAL = '[data-testid="report-modal"]';
export const STUDENT_ROWS = `${REPORT_MODAL} [data-testid="report-student-row"]`;
export const STUDENT_TABLE = `${REPORT_MODAL} [aria-label="Students table"] table`;
export const STATUS_TABLE = `${REPORT_MODAL} [aria-label="Students by status table"] table`;
export const GOAL_TABLE = `${REPORT_MODAL} [aria-label="Performance by goal table"] table`;
export const FILTER = `${REPORT_MODAL} #report-filter-select`;
export const THRESHOLD = `${REPORT_MODAL} .report-filter-input`;

export const parseClassName = (className: string) => {
  const match = /^(.+) (\d{4})\.([12])$/.exec(className);
  if (!match) throw new Error(`Invalid class name: ${className}`);
  const [, topic, year, semester] = match;
  return { topic, year: Number(year), semester: Number(semester), id: `${topic}-${year}-${semester}` };
};

export const reportButton = (className: string): string =>
  `[data-testid="report-class-${parseClassName(className).id}"]`;

/** Builds test data, not the implementation of the real academic rules. */
export function buildReport(className: string, students: StudentEntry[]): ReportData {
  const { topic, year, semester, id } = parseClassName(className);
  const countOf = (status: StudentEntry['status']) => students.filter(s => s.status === status).length;
  return {
    classId: id, topic, year, semester,
    totalEnrolled: students.length,
    studentsAverage: students.length ? students.reduce((sum, s) => sum + s.finalGrade, 0) / students.length : 0,
    approvedCount: countOf('APPROVED'), inFinalCount: countOf('IN_FINAL'),
    approvedFinalCount: countOf('APPROVED_FINAL'), notApprovedCount: countOf('FAILED'),
    evaluationPerformance: [], students, generatedAt: REPORT_DATE
  };
}

interface Reply {
  status: number;
  body: unknown;
}

function signal() {
  let resolve!: () => void;
  const promise = new Promise<void>(done => { resolve = done; });
  return { promise, resolve };
}

/** A response can be held until a scenario observes the loading indicator. */
class ResponseGate {
  readonly requested = signal();
  readonly released = signal();
}

/**
 * One isolated browser and set of HTTP fixtures per Cucumber scenario.
 * All application API requests are intercepted; no real class is created or deleted.
 * Only the report and the initial read-only lists are stubbed. Unexpected API
 * requests fail the scenario rather than reaching the real server.
 */
export class ReportGuiSession {
  private browser?: Browser;
  page!: Page;
  private readonly classes = new Map<string, Class>();
  private readonly reports = new Map<string, Reply>();
  private readonly gates = new Map<string, ResponseGate>();
  private readonly pending = new Set<Promise<void>>();
  private readonly failures: string[] = [];
  private readonly baseUrl = process.env.REPORT_GUI_URL || 'http://localhost:3004';
  private readonly apiOrigin = new URL(process.env.REPORT_API_URL || 'http://localhost:3005').origin;

  async start(): Promise<void> {
    // Respect CHROME_PATH; retain the existing Windows installation as a fallback.
    const windowsChrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
    const executablePath = process.env.CHROME_PATH || (existsSync(windowsChrome) ? windowsChrome : undefined);
    this.browser = await launch({
      headless: process.env.REPORT_HEADLESS !== 'false',
      ...(executablePath ? { executablePath } : {})
    });
    this.page = await this.browser.newPage();
    this.page.setDefaultTimeout(10000);
    await this.page.setViewport({ width: 1280, height: 720 });
    await this.page.setRequestInterception(true);
    this.page.on('request', request => {
      const task = this.handleRequest(request).catch(error => {
        this.failures.push(`${request.method()} ${request.url()}: ${String(error)}`);
      });
      this.pending.add(task);
      void task.then(() => this.pending.delete(task));
    });
  }

  private async handleRequest(request: HTTPRequest): Promise<void> {
    const url = new URL(request.url());
    const path = url.pathname;
    if (!path.startsWith('/api/') && path !== '/api' && url.origin !== this.apiOrigin) {
      await request.continue(); // front-end assets, not application API calls
      return;
    }
    let reply: Reply | undefined;
    if (url.origin === this.apiOrigin && request.method() === 'GET') {
      if (path === '/api/classes') {
        reply = { status: 200, body: Array.from(this.classes.values()) };
      } else if (path === '/api/students') {
        const students = new Map<string, Student>();
        this.classes.forEach(c => c.enrollments.forEach(e => students.set(e.student.cpf, e.student)));
        reply = { status: 200, body: Array.from(students.values()) };
      } else {
        const match = /^\/api\/classes\/([^/]+)\/report$/.exec(path);
        if (match) {
          const id = decodeURIComponent(match[1]);
          reply = this.reports.get(id);
          const gate = this.gates.get(id);
          if (gate && reply) {
            gate.requested.resolve();
            await gate.released.promise;
          }
        }
      }
    }
    if (!reply) {
      const message = `Unexpected report GUI API request: ${request.method()} ${request.url()}`;
      this.failures.push(message);
      reply = { status: 500, body: { error: message } };
    }
    await request.respond({
      status: reply.status,
      contentType: 'application/json',
      headers: { 'Access-Control-Allow-Origin': '*' },
      body: JSON.stringify(reply.body)
    });
  }

  private addClass(className: string, students: Student[]): string {
    const identity = parseClassName(className);
    this.classes.set(identity.id, {
      ...identity,
      averageCalculationSpecification: {
        gradeWeights: { MANA: 0, MPA: 7, MA: 10 },
        goalWeights: EVALUATION_GOALS.reduce<Record<string, number>>((weights, goal) => {
          weights[goal] = 1;
          return weights;
        }, {})
      },
      enrollments: students.map(student => ({ student, evaluations: [] }))
    });
    return identity.id;
  }

  addReport(className: string, entries: StudentEntry[]): void {
    const id = this.addClass(className, entries.map((entry, index) => ({
      cpf: entry.studentId, name: entry.name, email: `student${index}@example.test`
    })));
    this.reports.set(id, { status: 200, body: buildReport(className, entries) });
  }

  addUngradedClass(className: string): void {
    // A nonempty class with no evaluations, not just a class without students.
    const id = this.addClass(className, [
      { cpf: '90000000000', name: 'Ana Souza', email: 'ana@example.test' },
      { cpf: '90000000001', name: 'João Silva', email: 'joao@example.test' }
    ]);
    this.reports.set(id, { status: 400, body: { error: NO_GRADES_MESSAGE } });
  }

  reportFor(className: string): ReportData {
    const reply = this.reports.get(parseClassName(className).id);
    if (!reply || reply.status !== 200) throw new Error(`No successful report fixture for ${className}`);
    return reply.body as ReportData;
  }

  holdReport(className: string): void {
    this.reportFor(className); // fail early if the Given did not establish the report
    this.gates.set(parseClassName(className).id, new ResponseGate());
  }

  async releaseReport(): Promise<void> {
    if (this.gates.size !== 1) throw new Error('Expected exactly one held report');
    const gate = Array.from(this.gates.values())[0];
    await gate.requested.promise;
    gate.released.resolve();
  }

  async openPage(pageName: string): Promise<void> {
    await this.page.goto(this.baseUrl, { waitUntil: 'domcontentloaded' });
    const tab = `[data-testid="${pageName.toLowerCase()}-tab"]`;
    await this.page.waitForSelector(tab, { visible: true });
    await this.page.click(tab);
    if (pageName === 'Classes') await this.page.waitForSelector('.classes-container', { visible: true });
  }

  async clickReport(className: string): Promise<void> {
    const button = reportButton(className);
    await this.page.waitForSelector(button, { visible: true });
    await this.page.click(button);
  }

  async close(): Promise<void> {
    // Release a held request even when a scenario failed before the release step.
    this.gates.forEach(gate => gate.released.resolve());
    try {
      await Promise.all(Array.from(this.pending));
    } finally {
      await this.browser?.close();
    }
    if (this.failures.length) throw new Error(this.failures.join('\n'));
  }
}
