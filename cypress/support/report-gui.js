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
  const gates = new Map();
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
  function reportFor(name) {
    const reply = reports.get(parseClassName(name).id);
    if (!reply || reply.statusCode !== 200) throw new Error(`No successful report fixture for ${name}`);
    return reply.body;
  }
  // Keep the HTTP response pending until the scenario explicitly releases it.
  function holdReport(name) {
    reportFor(name);
    const id = parseClassName(name).id;
    if (gates.has(id)) throw new Error(`Report already held: ${name}`);
    let release;
    const pending = new Promise(resolve => { release = resolve; });
    gates.set(id, { pending, release });
  }
  function releaseReport() {
    if (gates.size !== 1) throw new Error('Expected exactly one held report');
    return cy.then(() => {
      gates.forEach(gate => gate.release());
    }).then(() => cy.wait('@heldReport').its('response.statusCode').should('eq', 200));
  }
  function releaseAllReports() {
    // Also release pending requests if a scenario fails before the release step.
    gates.forEach(gate => gate.release());
  }
  function intercept() {
    // Catch every API request, including unexpected mutations, rather than forwarding to a server.
    cy.intercept({ url: '**/api/**' }, req => {
      const { pathname } = new URL(req.url);
      let reply;
      let gate;
      if (req.method === 'GET') {
        if (pathname === '/api/classes') {
          reply = { statusCode: 200, body: Array.from(classes.values()) };
        } else if (pathname === '/api/students') {
          const students = new Map();
          classes.forEach(c => c.enrollments.forEach(e => students.set(e.student.cpf, e.student)));
          reply = { statusCode: 200, body: Array.from(students.values()) };
        } else {
          const match = /^\/api\/classes\/([^/]+)\/report$/.exec(pathname);
          if (match) {
            const id = decodeURIComponent(match[1]);
            reply = reports.get(id);
            gate = gates.get(id);
          }
        }
      }
      if (!reply) throw new Error(`Unexpected report GUI API request: ${req.method} ${req.url}`);
      const respond = () => req.reply({ ...reply, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' } });
      if (gate) {
        req.alias = 'heldReport';
        return gate.pending.then(respond);
      }
      respond();
    });
  }
  return { addReport, addUngradedClass, reportFor, holdReport, releaseReport, releaseAllReports, intercept };
}
export function sortRows(rows) {
  return [...rows].sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
}

export function readTableRows(rows) {
  return Array.from(rows, row => Array.from(row.querySelectorAll('td'), cell => cell.textContent.trim()));
}

// Compare all rows, including duplicates, independently of display order.
export function expectRows(selector, expected) {
  return cy.get(selector).should($rows => {
    expect(sortRows(readTableRows($rows))).to.deep.equal(sortRows(expected));
  });
}

export const GOAL_TABLE = `${MODAL} [aria-label="Performance by goal table"] table`;
export const FILTER = `${MODAL} #report-filter-select`;
const viewOfLabel = label => {
  const view = label.toLowerCase().replace(' chart', '');
  if (!['table', 'bar', 'pie'].includes(view)) throw new Error(`Unknown report view: ${label}`);
  return view;
};
const viewButton = view => `${MODAL} [data-testid="report-view-${view}"]`;
const chartSelector = view => `${MODAL} [data-testid="status-chart-${view}"]`;
const viewSelector = view => view === 'table' ? STATUS_TABLE : chartSelector(view);
export function selectView(label) {
  const view = viewOfLabel(label);
  cy.get(viewButton(view)).should('be.visible').click();
  cy.get(viewButton(view)).should('have.attr', 'aria-pressed', 'true');
}
export function expectView(label) {
  const view = viewOfLabel(label);
  cy.get(viewButton(view)).should('have.attr', 'aria-pressed', 'true');
  cy.get(viewSelector(view)).should('be.visible');
  for (const other of ['table', 'bar', 'pie'].filter(item => item !== view)) {
    cy.get(viewSelector(other)).should('not.exist');
    cy.get(viewButton(other)).should('have.attr', 'aria-pressed', 'false');
  }
}
export function reportSection(title) {
  const exactTitle = new RegExp(
    `^${Cypress._.escapeRegExp(title)}$`
  );
  return cy.contains(`${MODAL} .report-section h4`, exactTitle)
    .closest('.report-section');
}
const statusOfLabel = label => {
  const status = Object.keys(LABELS).find(key => LABELS[key] === label);
  if (!status) throw new Error(`Unknown academic status: ${label}`);
  return status;
};
// Preserve the original test's numerical tolerance (Jest toBeCloseTo(..., 4)).
const close = (actual, expected) => expect(Math.abs(actual - expected)).to.be.lessThan(0.00005);
export function expectChart(rows) {
  const total = rows.reduce((sum, row) => sum + Number(row.students), 0);
  expect(total).to.be.greaterThan(0);
  cy.get(`${chartSelector('bar')}, ${chartSelector('pie')}`).should('be.visible').and($charts => {
    expect($charts).to.have.length(1);
    const chart = $charts[0];
    const isBar = chart.getAttribute('data-testid') === 'status-chart-bar';
    const segments = Array.from(chart.querySelectorAll('[data-testid^="chart-segment-"]'));
    const drawn = isBar ? rows : rows.filter(row => Number(row.students) > 0);
    const segmentId = row => `chart-segment-${statusOfLabel(row.status)}`;
    expect(segments.map(el => el.getAttribute('data-testid')).sort()).to.deep.equal(drawn.map(segmentId).sort());

    const ticks = Array.from(chart.querySelectorAll('line'), line => ({
      y: Number(line.getAttribute('y1')),
      label: line.parentElement.querySelector('text')?.textContent.trim()
    }));
    const baseline = Math.max(...ticks.map(tick => tick.y));
    const plotHeight = baseline - Math.min(...ticks.map(tick => tick.y));
    if (isBar) {
      expect(ticks.map(tick => tick.label).sort()).to.deep.equal(['0%', '25%', '50%', '75%', '100%'].sort());
      expect(plotHeight).to.be.greaterThan(0);
      ticks.forEach(tick => close((baseline - tick.y) / plotHeight, parseFloat(tick.label) / 100));
    }
    const arcs = new Map();
    for (const row of drawn) {
      const segment = segments.find(el => el.getAttribute('data-testid') === segmentId(row));
      const attr = key => segment.getAttribute(key);
      expect(attr('data-count')).to.equal(row.students);
      expect(attr('data-percentage')).to.equal(row.percentage);
      const share = Number(row.students) / total;
      const tag = segment.tagName.toLowerCase();
      if (isBar) {
        expect(tag).to.equal('rect');
        const [valueText, statusText] = segment.parentElement.querySelectorAll('text');
        const spans = Array.from(statusText.querySelectorAll('tspan'));
        expect(valueText.textContent.trim()).to.equal(`${row.students} (${row.percentage})`);
        expect(spans.length ? spans.map(span => span.textContent.trim()).join(' ') : statusText.textContent.trim()).to.equal(row.status);
        close(Number(attr('height')) / plotHeight, share);
        close(Number(attr('y')) + Number(attr('height')), baseline);
      } else if (tag === 'circle') {
        expect(share).to.equal(1);
        expect(Number(attr('r'))).to.be.greaterThan(0);
      } else {
        expect(tag).to.equal('path');
        const number = '([-+\\d.eE]+)';
        const match = new RegExp(`^M ${number} ${number} L ${number} ${number} A ${number} ${number} 0 ([01]) 1 ${number} ${number} Z$`).exec(attr('d') || '');
        expect(match).not.to.be.null;
        const [cx, cy, sx, sy, rx, ry, flag, ex, ey] = match.slice(1).map(Number);
        const sweep = (Math.atan2(ey - cy, ex - cx) - Math.atan2(sy - cy, sx - cx) + 2 * Math.PI) % (2 * Math.PI);
        close(sweep / (2 * Math.PI), share);
        expect(flag).to.equal(share > 0.5 ? 1 : 0);
        expect(rx).to.be.greaterThan(0);
        close(ry, rx);
        close(Math.hypot(sx - cx, sy - cy), rx);
        close(Math.hypot(ex - cx, ey - cy), rx);
        arcs.set(segmentId(row), { cx, cy, sx, sy, ex, ey, radius: rx });
      }
    }
    if (!isBar) {
      if (arcs.size) {
        const ordered = segments.map(el => arcs.get(el.getAttribute('data-testid')));
        ordered.forEach((arc, index) => {
          const next = ordered[(index + 1) % ordered.length];
          close(arc.cx, next.cx);
          close(arc.cy, next.cy);
          close(arc.radius, next.radius);
          close(arc.ex, next.sx);
          close(arc.ey, next.sy);
        });
      }
      const legend = Array.from(chart.closest('.report-chart').querySelectorAll('.report-chart-legend li'), item => item.textContent.trim());
      expect(legend.sort()).to.deep.equal(rows.map(row => `${row.status}: ${row.students} (${row.percentage})`).sort());
    }
  });
}

// Exercise the actual select and number input, not React's internal state.
export const THRESHOLD = `${MODAL} .report-filter-input`;
export function selectFilter(label) {
  return cy.get(FILTER).should('be.visible').then($select => {
    const option = Array.from($select[0].options).find(item => item.textContent.trim() === label);
    expect(option, `filter option: ${label}`).not.to.be.undefined;
    const value = option.value;
    cy.get(FILTER).select(value);
    cy.get(FILTER).should('have.value', value);
  });
}
export function enterThreshold(text) {
  cy.get(THRESHOLD).should('be.visible').clear();
  if (text !== '') cy.get(THRESHOLD).type(text);
  return cy.get(THRESHOLD).should('have.value', text);
}
