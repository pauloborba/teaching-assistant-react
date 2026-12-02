import { After, Before, Given, Then, When } from '@badeball/cypress-cucumber-preprocessor';
import {
  MODAL, STATUS_TABLE, GOAL_TABLE, STUDENT_TABLE, STUDENT_ROWS,
  parseClassName, reportButton, selectFilter
} from '../support/report-gui';

const ERROR = '[data-testid="error-message"]';
const PIE = `${MODAL} [data-testid="status-chart-pie"]`;
const FOOTER = `${MODAL} .report-footer`;
const idOf = name => parseClassName(name).id;
const order = (a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b));
const sorted = rows => rows.slice().sort(order);
const cells = $rows => Array.from($rows, row => Array.from(row.querySelectorAll('td'), cell => cell.textContent.trim()));
const text = (selector, expected) => cy.get(selector).should('be.visible').and($element => {
  expect($element.text().trim()).to.equal(expected);
});
function sameRows(selector, table) {
  return cy.get(selector).should($rows => {
    expect(sorted(cells($rows))).to.deep.equal(sorted(table.rows()));
  });
}

let origin;
let visited;
let response;
let beforeReport;
let changedByReport;
const trace = message => cy.task('report:trace', message, { log: false });

// A fresh, real Express application serves the React build on the same origin.
Before({ tags: '@report-e2e' }, () => {
  origin = response = beforeReport = undefined;
  visited = changedByReport = false;
  trace('Before: starting browser server');
  return cy.task('report:startBrowser').then(url => {
    origin = url;
    return trace(`Before: server task returned ${url}`);
  });
});

After({ tags: '@report-e2e' }, () => {
  trace('After: requesting server stop');
  return cy.task('report:stop').then(() => trace('After: server stop returned'));
});

Given('the integrated report has class {string} with these enrollments:', (name, table) =>
  cy.task('report:addClass', { id: idOf(name), rows: table.hashes() }));

Given('the integrated report has these grades for class {string}:', (name, table) =>
  cy.task('report:setGrades', { id: idOf(name), rows: table.hashes() }));

When('I open the integrated report for class {string}', name => {
  if (!visited) {
    // Observe real HTTP traffic only; no handler supplies or changes a response.
    cy.intercept('GET', `${origin}/api/classes/*/report`).as('integratedReport');
    trace(`Before cy.visit: ${origin}`);
    cy.visit(origin);
    trace('After cy.visit');
    visited = true;
  }
  trace(`Opening class ${name}`);
  cy.get('[data-testid="classes-tab"]').should('be.visible').click();
  const button = reportButton(name);
  cy.get(button).should('be.visible');
  cy.task('report:snapshot').then(snapshot => { beforeReport = snapshot; });
  trace('Before report click');
  cy.get(button).click();
  trace('After report click; waiting for real response');
  cy.wait('@integratedReport').then(interception => {
    expect(interception.request.url).to.equal(`${origin}/api/classes/${encodeURIComponent(idOf(name))}/report`);
    expect(interception.response, 'real report response').to.exist;
    response = interception.response;
  });
  trace('Report response observed');
  return cy.task('report:snapshot').then(snapshot => {
    changedByReport = changedByReport || beforeReport !== snapshot;
  });
});

Then('the integrated report request should return {int}', status => {
  expect(response, 'report response').to.exist;
  expect(response.statusCode).to.equal(status);
  expect(response.headers['content-type']).to.match(/^application\/json\b/i);
  if (status === 200) return cy.get(FOOTER).should('be.visible');
});

Then('the integrated report should display {int} enrolled students and class average {string} in the first student row', (count, average) => {
  text(`${MODAL} .report-summary`, `Enrolled Students: ${count}`);
  cy.get(STUDENT_TABLE).should('be.visible');
  return cy.get(`${STUDENT_TABLE} tbody tr`).should($rows => {
    const allRows = cells($rows);
    expect(allRows[0]).to.deep.equal(['Class Average', average, '']);
    expect(allRows.filter(row => row[0] === 'Class Average')).to.have.length(1);
    expect($rows[0].classList.contains('report-average-row')).to.equal(true);
  });
});

Then('the integrated status table should contain exactly:', table => sameRows(`${STATUS_TABLE} tbody tr`, table));
Then('the integrated goal table should contain exactly:', table => sameRows(`${GOAL_TABLE} tbody tr`, table));
Then('the integrated student list should contain exactly:', table => sameRows(STUDENT_ROWS, table));

Then('the integrated goal table should include the row {string} with average {string}, MANA {int}, MPA {int}, MA {int} and {int} evaluated students', (goal, average, mana, mpa, ma, count) =>
  cy.get(`${GOAL_TABLE} tbody tr`).should($rows => {
    expect(cells($rows).filter(row => row[0] === goal)).to.deep.equal([
      [goal, average, String(mana), String(mpa), String(ma), String(count)]
    ]);
  }));

Then('the integrated report should display the generation time returned by the server', () => {
  const value = response.body.generatedAt;
  expect(value).to.be.a('string');
  expect(Number.isFinite(Date.parse(value))).to.equal(true);
  return cy.window().then(win => text(FOOTER, `Generated at ${new win.Date(value).toLocaleString()}`));
});

When('I select the integrated report view {string}', view => {
  if (!['table', 'bar', 'pie'].includes(view)) throw new Error(`Unknown report view: ${view}`);
  const selector = `${MODAL} [data-testid="report-view-${view}"]`;
  cy.get(selector).should('be.visible').click();
  return cy.get(selector).should('have.attr', 'aria-pressed', 'true');
});

Then('the integrated pie chart should contain exactly:', table => {
  cy.get(PIE).should('be.visible');
  return cy.get(`${PIE} [data-count]`).should($elements => {
    const actual = Array.from($elements, element => [
      (element.getAttribute('data-testid') || '').replace('chart-segment-', ''),
      element.getAttribute('data-count') || '', element.getAttribute('data-percentage') || ''
    ]);
    expect(sorted(actual)).to.deep.equal(sorted(table.rows()));
  });
});

Then('the integrated pie chart should be unavailable with the message {string}', message => {
  cy.get(PIE).should('not.exist');
  return text(`${MODAL} .report-distribution-note`, message);
});

When('I select the integrated student filter {string}', label => selectFilter(label));
Then('the integrated filter count should be {string}', count => text(`${MODAL} .report-filter-count`, count));

Then('the integrated report should be closed with the error {string}', message => {
  cy.get(MODAL).should('not.exist');
  return text(ERROR, `Error: ${message}`);
});

Then('the integrated report should have no visible error', () => cy.get(ERROR).should('not.exist'));

Then('the integrated report queries should not have changed the stored academic data', () => {
  expect(changedByReport).to.equal(false);
  return cy.task('report:snapshot').should('equal', beforeReport);
});

When('I close the integrated report', () => {
  cy.get(`${MODAL} [aria-label="Close report"]`).click();
  return cy.get(MODAL).should('not.exist');
});

When('I change the evaluation of {string} in {string} to {string} in class {string} through the application', (student, goal, grade, name) => {
  const id = idOf(name);
  cy.get('[data-testid="evaluations-tab"]').click();
  cy.get('#classSelect option').should($options => {
    expect(Array.from($options).some(option => option.value === id)).to.equal(true);
  });
  cy.get('#classSelect').select(id);
  cy.get('.evaluation-table tbody tr').should('be.visible');
  return cy.get('.evaluation-table').then($table => {
    const table = $table[0];
    const column = Array.from(table.querySelectorAll('thead th')).findIndex(th => th.textContent.trim() === goal);
    const row = Array.from(table.querySelectorAll('tbody tr')).findIndex(tr => tr.querySelector('td')?.textContent.trim() === student);
    expect(column, 'goal column').to.be.greaterThan(0);
    expect(row, 'student row').to.be.at.least(0);
    const cell = `.evaluation-table tbody tr:nth-child(${row + 1}) td:nth-child(${column + 1}) select`;
    // Register both observers before the UI change triggers real network requests.
    cy.intercept('PUT', `${origin}/api/classes/${encodeURIComponent(id)}/enrollments/*/evaluation`).as('integratedEvaluation');
    cy.intercept('GET', `${origin}/api/classes`).as('integratedReload');
    cy.get(cell).should('be.visible').select(grade);
    cy.wait('@integratedEvaluation').then(({ request, response }) => {
      expect(response.statusCode).to.equal(200);
      expect(request.body).to.deep.equal({ goal, grade });
    });
    cy.wait('@integratedReload').its('response.statusCode').should('equal', 200);
    return cy.get(cell).should('have.value', grade);
  });
});
