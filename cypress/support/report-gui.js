// HTTP fixtures for the report GUI scenarios; no real academic data is changed.
const DATE = '2026-11-20T14:30:00.000Z';
const NO_GRADES = 'Relatório de desempenho indisponível para turmas sem notas registradas';
const GOALS = ['Requirements', 'Configuration Management', 'Project Management', 'Design', 'Tests', 'Refactoring'];
const LABELS = { APPROVED: 'Approved', IN_FINAL: 'In Final Exam', APPROVED_FINAL: 'Approved at Final', FAILED: 'Not Approved' };
export const MODAL = '[data-testid="report-modal"]';
export const STATUS_TABLE = `${MODAL} [aria-label="Students by status table"] table`;
export const STUDENT_TABLE = `${MODAL} [aria-label="Students table"] table`;
export const STUDENT_ROWS = `${MODAL} [data-testid="report-student-row"]`;
export function parseClassName(name) {
  const match = /^(.+) (\d{4})\.([12])$/.exec(name);
  if (!match) throw new Error(`Invalid class name: ${name}`);
  const [, topic, year, semester] = match;
  return { topic, year: Number(year), semester: Number(semester), id: `${topic}-${year}-${semester}` };
}
export const reportButton = name => `[data-testid="report-class-${parseClassName(name).id}"]`;
export function makeReportGuiSession() {
  const classes = new Map();
  const reports = new Map();
  function addClass(name, students) {
    const identity = parseClassName(name);
    classes.set(identity.id, {
      ...identity,
      averageCalculationSpecification: {
        gradeWeights: { MANA: 0, MPA: 7, MA: 10 },
        goalWeights: Object.fromEntries(GOALS.map(goal => [goal, 1]))
      },
      enrollments: students.map(student => ({ student, evaluations: [] }))
    });
    return identity.id;
  }
  function addReport(name, rows) {
    const students = rows.map((row, index) => {
      const status = Object.keys(LABELS).find(key => LABELS[key] === row.status);
      if (!status) throw new Error(`Unknown academic status: ${row.status}`);
      return { studentId: String(90000000000 + index), name: row.student, finalGrade: Number(row['final grade']), status };
    });
    const id = addClass(name, students.map((entry, index) => ({ cpf: entry.studentId, name: entry.name, email: `student${index}@example.test` })));
    const { topic, year, semester } = parseClassName(name);
    const count = status => students.filter(student => student.status === status).length;
    reports.set(id, { statusCode: 200, body: {
      classId: id, topic, year, semester, totalEnrolled: students.length,
      studentsAverage: students.length ? students.reduce((sum, s) => sum + s.finalGrade, 0) / students.length : 0,
      approvedCount: count('APPROVED'), inFinalCount: count('IN_FINAL'),
      approvedFinalCount: count('APPROVED_FINAL'), notApprovedCount: count('FAILED'),
      evaluationPerformance: [], students, generatedAt: DATE
    } });
  }
  function addUngradedClass(name) {
    const id = addClass(name, [
      { cpf: '90000000000', name: 'Ana Souza', email: 'ana@example.test' },
      { cpf: '90000000001', name: 'João Silva', email: 'joao@example.test' }
    ]);
    reports.set(id, { statusCode: 400, body: { error: NO_GRADES } });
  }
  function intercept() {
    // Catch every API request, including unexpected mutations, rather than forwarding to a server.
    cy.intercept({ url: '**/api/**' }, req => {
      const { pathname } = new URL(req.url);
      let reply;
      if (req.method === 'GET') {
        if (pathname === '/api/classes') {
          reply = { statusCode: 200, body: Array.from(classes.values()) };
        } else if (pathname === '/api/students') {
          const students = new Map();
          classes.forEach(c => c.enrollments.forEach(e => students.set(e.student.cpf, e.student)));
          reply = { statusCode: 200, body: Array.from(students.values()) };
        } else {
          const match = /^\/api\/classes\/([^/]+)\/report$/.exec(pathname);
          if (match) reply = reports.get(decodeURIComponent(match[1]));
        }
      }
      if (!reply) throw new Error(`Unexpected report GUI API request: ${req.method} ${req.url}`);
      req.reply({ ...reply, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' } });
    });
  }
  return { addReport, addUngradedClass, intercept };
}
export function expectRows(selector, expected) {
  const sort = rows => [...rows].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  cy.get(selector).should($rows => {
    const actual = Array.from($rows, row => Array.from(row.querySelectorAll('td'), cell => cell.textContent.trim()));
    expect(sort(actual)).to.deep.equal(sort(expected));
  });
}
