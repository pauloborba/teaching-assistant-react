import { After, Before, Given, Then, When } from '@badeball/cypress-cucumber-preprocessor';
import {
  MODAL, STATUS_TABLE, GOAL_TABLE, STUDENT_TABLE, STUDENT_ROWS, expectRows, selectView, expectView, expectChart, selectFilter, enterThreshold
} from '../support/report-gui';

// Independent input and expected values; no production calculations are imported.
const TOPIC = 'ESS';
const GOALS = ['Requirements', 'Configuration Management', 'Project Management', 'Design', 'Tests', 'Refactoring'];
const CONCEPT_POINTS = { MANA: 0, MPA: 7, MA: 10 };
const STATUS_LABELS = { APPROVED: 'Approved', IN_FINAL: 'In Final Exam', APPROVED_FINAL: 'Approved at Final', FAILED: 'Not Approved' };
const METRICS = [
  'Média', 'Número de alunos aprovados', 'Número de alunos aprovados por nota',
  'Número de alunos reprovados por nota', 'Número de alunos reprovados por falta'
];
// The middle class deliberately has three different academic statuses. Its
// Requirements and Design means remain 2 on the correlation's ordinal scale.
const CLASSES = [
  { year: 2025, semester: 1, format: 'csv', plans: [
    ['MANA', 'MANA', 'MANA', 'MANA', 'MANA', 'MANA'],
    ['MANA', 'MANA', 'MANA', 'MANA', 'MANA', 'MANA'],
    ['MANA', 'MANA', 'MANA', 'MANA', 'MANA', 'MANA']
  ] },
  { year: 2025, semester: 2, format: 'xlsx', plans: [
    ['MANA', 'MANA', 'MANA', 'MANA', 'MANA', 'MANA'],
    ['MPA', 'MPA', 'MPA', 'MPA', 'MANA', 'MANA'],
    ['MA', 'MA', 'MA', 'MA', 'MA', 'MA']
  ] },
  { year: 2026, semester: 1, format: 'csv', plans: [
    ['MA', 'MA', 'MA', 'MA', 'MA', 'MA'],
    ['MA', 'MA', 'MA', 'MA', 'MA', 'MA'],
    ['MA', 'MA', 'MA', 'MA', 'MA', 'MA']
  ] }
].map((entry, index) => ({
  ...entry, id: `${TOPIC}-${entry.year}-${entry.semester}`, period: `${entry.year}.${entry.semester}`,
  students: entry.plans.map((grades, studentIndex) => {
    const number = index * 3 + studentIndex + 1;
    return { grades, name: `Integration Student ${number}`,
      cpf: `900.000.000-0${number}`, email: `integration${number}@example.test` };
  })
}));
const identity = ({ name, cpf, email }) => ({ name, cpf, email });
const TOTAL = 3;
const IDS = CLASSES.map(entry => entry.id);
const IMPORT_FORM = 'form[data-testid="student-form"]';
const COMPARISON = '[data-cy="performance-comparison-section"]';
const CORRELATION = 'section[aria-labelledby="correlation-heading"]';
const tab = name => cy.get(`[data-testid="${name}-tab"]`).click();
const importForm = () => cy.contains(`${IMPORT_FORM} h2`, 'Sheet Import').closest('form');
const studentRow = student => cy.get(`[data-testid="student-row-${student.cpf}"]`);
const evaluationSelect = (student, goal) => cy.contains('.evaluation-table tbody tr', student.name)
  .find('select').eq(GOALS.indexOf(goal));
const classPath = entry => `/api/classes/${entry.id}`;

let origin;
let beforeAnalytics;

// Reuse the report E2E server: a new in-memory app and stable same-origin build.
Before({ tags: '@group-integration' }, () => {
  origin = beforeAnalytics = undefined;
  return cy.task('report:startBrowser').then(url => { origin = url; });
});
After({ tags: '@group-integration' }, () => cy.task('report:stop'));

function observe(method, pathname, alias) {
  return cy.intercept(method, `${origin}${pathname}`).as(alias);
}

function success(alias, verify) {
  return cy.wait(`@${alias}`).then(({ request, response }) => {
    expect(new URL(request.url).origin).to.equal(origin);
    expect(response, 'real HTTP response').to.exist;
    expect(response.statusCode).to.equal(200);
    expect(response.headers['content-type']).to.match(/^application\/json\b/i);
    if (verify) verify(request, response.body);
  });
}

function assertStudent(student) {
  return studentRow(student).should('be.visible').within(() => {
    cy.get('[data-testid="student-name"]').should('have.text', student.name);
    cy.get('[data-testid="student-cpf"]').should('have.text', student.cpf);
    cy.get('[data-testid="student-email"]').should('have.text', student.email);
  });
}

function importStudents(entry) {
  const csv = ['name,email,cpf', ...entry.students.map(({ name, email, cpf }) => `${name},${email},${cpf}`)].join('\n') + '\n';
  const fileName = `students-${entry.period}.${entry.format}`;
  cy.get('#class-select').select(entry.id).should('have.value', entry.id);
  cy.get('.students-list h2').should('have.text', 'Students (0)');
  importForm().find('.auto-enrollment-class').should('have.text', `${TOPIC} (${entry.year}/${entry.semester})`);
  // Select a genuine workbook for the XLSX class, not CSV bytes renamed to XLSX.
  const file = entry.format === 'xlsx'
    ? cy.fixture(`group-integration/${fileName}`, null).then(contents => ({
      contents, fileName, mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    }))
    : cy.wrap({ contents: Cypress.Buffer.from(csv, 'utf8'), fileName, mimeType: 'text/csv' }, { log: false });
  file.then(upload => importForm().find('input[type="file"]').selectFile(upload, { force: true }));
  importForm().contains('Arquivo pronto:').should('contain.text', fileName);
  importForm().find('button[type="submit"]').should('be.enabled').click();
  success('groupImport', (request, body) => {
    expect(request.headers['content-type']).to.match(/^multipart\/form-data\b/i);
    expect(body).to.include({ imported: TOTAL, duplicated: 0, enrolled: TOTAL });
  });
  importForm().find('[role="status"]').should('contain.text', 'Planilha de alunas importada corretamente');
  cy.get('.students-list h2').should('have.text', `Students (${TOTAL})`);
  return cy.wrap(entry.students).each(assertStudent);
}

function selectEvaluationClass(entry) {
  cy.get('#classSelect').select(entry.id).should('have.value', entry.id);
  cy.get('.evaluation-table tbody tr').should('have.length', TOTAL);
  return cy.wrap(entry.students).each(student => {
    cy.contains('.evaluation-table tbody tr', student.name).should('be.visible');
  });
}

function changeGrade(entry, student, goal, grade) {
  evaluationSelect(student, goal).should('not.have.value', grade).select(grade);
  success('groupGrade', (request, body) => {
    expect(decodeURIComponent(new URL(request.url).pathname)).to.equal(`${classPath(entry)}/enrollments/${student.cpf}/evaluation`);
    expect(request.body).to.deep.equal({ goal, grade });
    expect(body.student).to.deep.equal(identity(student));
    expect(body.evaluations).to.deep.include({ goal, grade });
  });
  return evaluationSelect(student, goal).should('have.value', grade);
}

function checkFilters(students, average) {
  const assertVisible = selected => {
    cy.get(`${MODAL} .report-filter-count`).should('have.text', `Showing ${selected.length} of ${TOTAL}`);
    if (selected.length) expectRows(STUDENT_ROWS, selected.map(studentRowValues));
    else cy.get(STUDENT_ROWS).should('not.exist');
    cy.get(`${STUDENT_TABLE} tbody tr`).first().find('td').eq(1).should('have.text', average.toFixed(1));
  };
  // Include all status choices, including the legitimate empty approved-at-final result.
  Object.entries(STATUS_LABELS).forEach(([status, label]) => {
    selectFilter(label);
    assertVisible(students.filter(student => student.status === status));
  });
  selectFilter('Below class average');
  assertVisible(students.filter(student => student.finalGrade < average));
  selectFilter('Final grade below...');
  enterThreshold('5');
  assertVisible(students.filter(student => student.finalGrade < 5));
  // The middle class has a real 10: a threshold of 10 must exclude that student.
  enterThreshold('10');
  assertVisible(students.filter(student => student.finalGrade < 10));
  selectFilter('All students');
  assertVisible(students);
}

const studentRowValues = student => [student.name, student.finalGrade.toFixed(1), STATUS_LABELS[student.status]];

function checkReport(entry, row) {
  const average = Number(row.average);
  const approved = Number(row.approved);
  const inFinal = Number(row.inFinal);
  const failed = Number(row.failed);
  const expectedStudents = entry.students.map((student, index) => ({
    studentId: student.cpf.replace(/[.-]/g, ''), name: student.name,
    finalGrade: Number(row.grades.split(',')[index]), status: row.statuses.split(',')[index]
  }));
  // Expected concept distributions are derived from the input plan, never from the API.
  const expectedGoals = GOALS.map((goal, index) => {
    const grades = goal === 'Design' ? row.design.split(',') : entry.students.map(student => student.grades[index]);
    const gradeDistribution = Object.fromEntries(['MANA', 'MPA', 'MA'].map(concept => [concept, grades.filter(grade => grade === concept).length]));
    return { goal, gradeDistribution, evaluatedStudents: TOTAL,
      averageGrade: Math.round(grades.reduce((sum, grade) => sum + CONCEPT_POINTS[grade], 0) / TOTAL * 100) / 100 };
  });
  const statusRows = [
    ['Approved', approved], ['In Final Exam', inFinal], ['Approved at Final', 0], ['Not Approved', failed]
  ].map(([status, count]) => ({ status, students: String(count), percentage: `${Math.round(count / TOTAL * 100)}%` }));
  const assertStatusTable = () => expectRows(`${STATUS_TABLE} tbody tr`, statusRows.map(({ status, students, percentage }) => [status, students, percentage]));
  cy.get(`[data-testid="report-class-${entry.id}"]`).should('be.visible').click();
  success('groupReport', (request, body) => {
    expect(new URL(request.url).pathname).to.equal(`${classPath(entry)}/report`);
    expect(body).to.include({ classId: entry.id, totalEnrolled: TOTAL, evaluatedStudentsCount: TOTAL,
      studentsAverage: average, approvedCount: approved, notApprovedCount: failed,
      inFinalCount: inFinal, approvedFinalCount: 0, failedByGradeCount: failed, failedByAbsenceCount: 0 });
    expect(body.students).to.have.deep.members(expectedStudents);
    expect(body.evaluationPerformance).to.have.deep.members(expectedGoals);
  });
  cy.get(MODAL).should('be.visible').and('contain.text', `Report of ${TOPIC} (${entry.period})`);
  cy.get(`${MODAL} .report-summary`).should('contain.text', `Enrolled Students: ${TOTAL}`);
  cy.get(`${STUDENT_TABLE} tbody tr`).first().should('contain.text', 'Class Average')
    .find('td').eq(1).should('have.text', average.toFixed(1));
  expectRows(STUDENT_ROWS, expectedStudents.map(studentRowValues));
  assertStatusTable();
  expectRows(`${GOAL_TABLE} tbody tr`, expectedGoals.map(({ goal, averageGrade, gradeDistribution, evaluatedStudents }) => [
    goal, averageGrade.toFixed(1), String(gradeDistribution.MANA), String(gradeDistribution.MPA), String(gradeDistribution.MA), String(evaluatedStudents)
  ]));
  // The existing geometry helper checks counts, labels, bar heights and pie arcs.
  // Exercise all three views on every class before and after the edits.
  selectView('Bar chart');
  expectView('Bar chart');
  expectChart(statusRows);
  selectView('Pie chart');
  expectView('Pie chart');
  expectChart(statusRows);
  selectView('Table');
  expectView('Table');
  assertStatusTable();
  // The middle class provides nontrivial subsets and empty results.
  if (entry.period === '2025.2') checkFilters(expectedStudents, average);
  cy.get(`${MODAL} .report-footer`).should('be.visible');
  cy.get(`${MODAL} button[aria-label="Close report"]`).click();
  return cy.get(MODAL).should('not.exist');
}

function checkComparison(rows) {
  // The expected values are supplied by Gherkin, independently of the report response.
  const metrics = Object.fromEntries(METRICS.map((metric, index) => [metric,
    Object.fromEntries(CLASSES.map((entry, i) => [entry.id,
      [Number(rows[i].average), Number(rows[i].approved), 0, Number(rows[i].failed), 0][index]]))]));
  cy.get(`${COMPARISON} [data-cy="topic-select"]`).select(TOPIC);
  CLASSES.forEach(entry => {
    cy.get(`${COMPARISON} [data-cy="class-option-${entry.id}"]`).click().should('have.attr', 'aria-checked', 'true');
  });
  METRICS.forEach(metric => {
    cy.get(`${COMPARISON} [data-cy="metric-option-${metric}"]`).click().should('have.attr', 'aria-checked', 'true');
  });
  cy.get(`${COMPARISON} [data-cy="generate-comparison-btn"]`).should('be.enabled').click();
  success('groupComparison', (request, body) => {
    expect(request.body).to.deep.equal({ topic: TOPIC, classIds: IDS, metrics: METRICS });
    expect(body).to.deep.equal({ topic: TOPIC, metrics, warnings: [] });
  });
  cy.get(`${COMPARISON} .comparison-chart-card`).should('have.length', METRICS.length);
  METRICS.forEach(metric => {
    const chart = `${COMPARISON} [data-cy="comparison-chart-${metric}"]`;
    cy.get(chart).should('be.visible').find('.chart-bar-fill').should('have.length', IDS.length);
    IDS.forEach(id => {
      cy.get(`${chart} [data-cy="chart-bar-${id}"]`).should('be.visible')
        .and('have.attr', 'data-value', String(metrics[metric][id]));
    });
  });
  return cy.get(`${COMPARISON} [data-cy="comparison-warning-alert"]`).should('not.exist');
}

Given('an isolated application with three empty classes of the same topic', () => {
  // Only empty classes are prepared by API; import and grading must use the GUI.
  cy.request(`${origin}/api/students`).its('body').should('deep.equal', []);
  cy.request(`${origin}/api/classes`).its('body').should('deep.equal', []);
  cy.wrap(CLASSES).each(entry => cy.request('POST', `${origin}/api/classes`, {
    topic: TOPIC, year: entry.year, semester: entry.semester
  }).then(response => {
    expect(response.status).to.equal(201);
    expect(response.body).to.include({ id: entry.id });
    expect(response.body.enrollments).to.deep.equal([]);
  }));
  // Spy only. The guard fails before an unexpected API call can reach another server.
  cy.intercept({ url: '**/api/**', middleware: true }, request => {
    const actualOrigin = new URL(request.url).origin;
    if (actualOrigin !== origin) {
      request.destroy();
      throw new Error(`Unexpected API origin: ${actualOrigin}; expected ${origin}`);
    }
  });
  observe('POST', '/api/students/import', 'groupImport');
  observe('PUT', '/api/classes/*/enrollments/*/evaluation', 'groupGrade');
  observe('GET', '/api/classes/*/report', 'groupReport');
  observe('POST', '/api/classes/comparison', 'groupComparison');
  observe('POST', '/api/classes/correlation', 'groupCorrelation');
  return cy.visit(origin);
});

When('I import three students into each class using CSV and XLSX through the student interface', () => {
  return cy.wrap(CLASSES).each(importStudents);
});

When('I record the six learning goal evaluations through the evaluation interface', () => {
  tab('evaluations');
  return cy.wrap(CLASSES).each(entry => {
    selectEvaluationClass(entry);
    return cy.wrap(entry.students).each(student =>
      cy.wrap(GOALS).each((goal, index) => changeGrade(entry, student, goal, student.grades[index])));
  });
});

Then('the group reports and comparison should show:', table => {
  const rows = table.hashes();
  expect(rows.map(row => row.period)).to.deep.equal(CLASSES.map(entry => entry.period));
  cy.task('report:snapshot').then(snapshot => { beforeAnalytics = snapshot; });
  tab('classes');
  cy.wrap(CLASSES).each((entry, index) => checkReport(entry, rows[index]));
  return cy.then(() => checkComparison(rows));
});

Then('the group correlation should show {int} for Requirements and Design across {int} classes', (coefficient, count) => {
  CLASSES.forEach(entry => {
    cy.contains(`${CORRELATION} button[aria-pressed]`, `${entry.year} · ${entry.semester}º semestre`)
      .click().should('have.attr', 'aria-pressed', 'true');
  });
  cy.contains(`${CORRELATION} label`, 'Variável A').find('select').select('Requirements');
  cy.contains(`${CORRELATION} label`, 'Variável B').find('select').select('Design');
  cy.contains(`${CORRELATION} button`, 'Ver dados de correlação').should('be.enabled').click();
  const interpretation = coefficient > 0 ? 'Strong positive correlation' : 'Strong negative correlation';
  success('groupCorrelation', (request, body) => {
    expect(request.body).to.deep.equal({ classIds: IDS, variables: ['Requirements', 'Design'] });
    expect(body).to.have.length(1);
    expect(body[0]).to.include({ firstVariable: 'Requirements', secondVariable: 'Design', dataPoints: count, interpretation });
    expect(body[0].value).to.be.closeTo(coefficient, 1e-10);
  });
  cy.get(`${CORRELATION} article`).should('have.length', 1).and('be.visible')
    .and('contain.text', 'Requirements ↔ Design').and('contain.text', `${count} turmas analisadas`)
    .and('contain.text', interpretation.toLowerCase()).and('contain.text', `(${coefficient.toFixed(2)})`);
  // All three analytics are read-only, including POST comparison/correlation.
  return cy.task('report:snapshot').then(snapshot => expect(snapshot).to.equal(beforeAnalytics));
});

When('I change Design to MA for the first class and MANA for the last class through the evaluation interface', () => {
  tab('evaluations');
  selectEvaluationClass(CLASSES[0]);
  cy.wrap(CLASSES[0].students).each(student => changeGrade(CLASSES[0], student, 'Design', 'MA'));
  selectEvaluationClass(CLASSES[2]);
  return cy.wrap(CLASSES[2].students).each(student => changeGrade(CLASSES[2], student, 'Design', 'MANA'));
});

Then('all imported students should retain their identities and class enrollments', () => {
  tab('students');
  cy.get('#class-select').select('');
  cy.get('.students-list h2').should('have.text', `Students (${CLASSES.length * TOTAL})`);
  cy.wrap(CLASSES.flatMap(entry => entry.students)).each(assertStudent);
  return cy.wrap(CLASSES).each(entry => {
    cy.get('#class-select').select(entry.id);
    cy.get('.students-list h2').should('have.text', `Students (${TOTAL})`);
    return cy.wrap(entry.students).each(assertStudent);
  }).then(() => cy.get('[data-testid="error-message"]').should('not.exist'));
});
