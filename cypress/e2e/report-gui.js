import { Before, After, Given, When, Then } from '@badeball/cypress-cucumber-preprocessor';
import { makeReportGuiSession, parseClassName, reportButton, expectRows, MODAL, STATUS_TABLE, STUDENT_TABLE, STUDENT_ROWS, selectView, expectView, expectChart, GOAL_TABLE, FILTER, reportSection, THRESHOLD, selectFilter, enterThreshold } from '../support/report-gui';

let session;
Before({ tags: '@report-gui' }, () => {
  session = makeReportGuiSession();
  session.intercept();
});
After({ tags: '@report-gui' }, () => {
  if (session) session.releaseAllReports();
  session = undefined;
});

Given('the class {string} has the following students and academic statuses:', (name, table) => {
  session.addReport(name, table.hashes());
});
Given('the class {string} has no student grades recorded in the system', name => {
  session.addUngradedClass(name);
});
Given('I am at the {string} page', name => {
  cy.visit('/');
  cy.get(`[data-testid="${name.toLowerCase()}-tab"]`).should('be.visible').click();
  if (name === 'Classes') cy.get('.classes-container').should('be.visible');
});
When('I view the performance report for class {string}', name => {
  cy.get(reportButton(name)).should('be.visible').click();
});
Then('I should see the performance report for class {string}', name => {
  const { topic, year, semester } = parseClassName(name);
  cy.get(`${MODAL} .report-summary`).should('be.visible');
  cy.get(`${MODAL} h3`).should('have.text', `Report of ${topic} (${year}.${semester})`);
});
Then('the report should display the students by status:', table => {
  cy.get(STATUS_TABLE).should('be.visible');
  expectRows(`${STATUS_TABLE} tbody tr`, table.hashes().map(row => [row.status, row.students, row.percentage]));
});
Then('the report should list the students with their final grades and statuses:', table => {
  cy.get(STUDENT_TABLE).should('be.visible');
  expectRows(STUDENT_ROWS, table.hashes().map(row => [row.student, row['final grade'], row.status]));
});
Then('I should see the error message {string}', message => {
  cy.get('[data-testid="error-message"]').should('be.visible').and('contain.text', message);
});
Then('I do not see the performance report for class {string}', name => {
  const { topic, year, semester } = parseClassName(name);
  cy.get(MODAL).should('not.exist');
  cy.get('body').should('not.contain.text', `Report of ${topic} (${year}.${semester})`);
});

Given('the class {string} has the following performance metrics by goal:', (name, table) => {
  session.reportFor(name).evaluationPerformance = table.hashes().map(row => ({
    goal: row.goal, averageGrade: Number(row.average),
    gradeDistribution: { MANA: Number(row.MANA), MPA: Number(row.MPA), MA: Number(row.MA) },
    evaluatedStudents: Number(row['evaluated students'])
  }));
});
Given('the class {string} has no performance metrics by goal available', name => {
  session.reportFor(name).evaluationPerformance = [];
});
Given('I am viewing the performance report for class {string} as a {string}', (name, view) => {
  cy.get(reportButton(name)).should('be.visible').click();
  selectView(view);
  expectView(view);
});
When('I request to view the performance report as a {string}', view => selectView(view));
Then('I should see the performance report displayed as a {string}', view => expectView(view));
Then('the chart should represent the students by status as:', table => expectChart(table.hashes()));
Then('the report summary should show {int} enrolled students', count => {
  cy.get(`${MODAL} .report-summary`).should('be.visible').and('have.text', `Enrolled Students: ${count}`);
});
Then('the class average should not be displayed in the report summary', () => {
  cy.get(`${MODAL} .report-summary`).should('not.contain.text', 'Class Average');
});
Then('the student table should display the class average {float} as its first row', average => {
  cy.get(STUDENT_TABLE).should('be.visible');
  cy.get(`${STUDENT_TABLE} tbody tr`).should($rows => {
    const rows = Array.from($rows, row => Array.from(row.querySelectorAll('td'), td => td.textContent.trim()));
    expect(rows[0]).to.deep.equal(['Class Average', average.toFixed(1), '']);
    expect(rows.filter(row => row[0] === 'Class Average')).to.have.length(1);
  });
});
Then('the class average row should be visually highlighted', () => {
  cy.get(STUDENT_TABLE).should($table => {
    const table = $table[0];
    const average = table.querySelector('tbody tr:first-child td');
    const student = table.querySelector('[data-testid="report-student-row"] td');
    expect(average).not.to.be.null;
    expect(student).not.to.be.null;
    const win = table.ownerDocument.defaultView;
    const averageStyle = win.getComputedStyle(average);
    expect(averageStyle.backgroundColor).not.to.equal(win.getComputedStyle(student).backgroundColor);
    expect(Number(averageStyle.fontWeight)).to.be.at.least(600);
  });
});
Then('the report should show its generation date and time as {string}', date => {
  cy.window().then(win => {
    cy.get(`${MODAL} .report-footer`).should('be.visible')
      .and('have.text', `Generated at ${new win.Date(date).toLocaleString()}`);
  });
});
Then('the student filter should be {string}', label => {
  cy.get(FILTER).should($select => {
    expect($select[0].selectedOptions[0].textContent.trim()).to.equal(label);
  });
});
Then('the student list should show {int} of {int} students', (shown, total) => {
  cy.get(`${MODAL} .report-filter-count`).should('have.text', `Showing ${shown} of ${total}`);
  cy.get(STUDENT_TABLE).should($table => {
    expect($table[0].querySelectorAll('[data-testid="report-student-row"]')).to.have.length(shown);
  });
});
Then('the report should display the performance by goal:', table => {
  cy.get(GOAL_TABLE).should('be.visible');
  cy.get(`${GOAL_TABLE} th`).should($cells => {
    expect(Array.from($cells, cell => cell.textContent.trim())).to.deep.equal(
      ['Goal', 'Average', 'Grade Distribution', 'Evaluated Students', 'MANA', 'MPA', 'MA']);
  });
  expectRows(`${GOAL_TABLE} tbody tr`, table.hashes().map(row =>
    [row.goal, row.average, row.MANA, row.MPA, row.MA, row['evaluated students']]));
});
Then('the performance by goal section should show {string}', message => {
  reportSection('Performance by Goal').should('contain.text', message);
});
Then('no performance by goal table should be displayed', () => cy.get(GOAL_TABLE).should('not.exist'));
Then('the status table should not be displayed', () => cy.get(STATUS_TABLE).should('not.exist'));

// Keep the same filter actions for Given and When steps.
Given('I have selected the student filter {string}', label => selectFilter(label));
Given('I have entered {string} as the grade threshold', threshold => enterThreshold(threshold));
When('I filter the students by {string}', label => selectFilter(label));
When('I enter {string} as the grade threshold', threshold => enterThreshold(threshold));
When('I clear the grade threshold', () => enterThreshold(''));

Then('the student list should contain exactly {string}', names => {
  const expected = names ? names.split(',').map(name => name.trim()).sort() : [];
  cy.get(STUDENT_TABLE).should($table => {
    const actual = Array.from($table[0].querySelectorAll('[data-testid="report-student-row"]'),
      row => row.querySelector('td').textContent.trim()).sort();
    expect(actual).to.deep.equal(expected);
  });
});
Then('the students section should show {string}', message => {
  reportSection('Students').should('contain.text', message);
});
Then('no student rows should be displayed', () => cy.get(STUDENT_ROWS).should('not.exist'));
Then('the grade threshold should be empty', () => cy.get(THRESHOLD).should('have.value', ''));
Then('the threshold validation message should not be displayed', () => {
  cy.get(`${MODAL} #report-threshold-error`).should('not.exist');
});
Then('the grade threshold field should not be displayed', () => cy.get(THRESHOLD).should('not.exist'));

// Closing, focus restoration and controlled loading.
Given('the performance report for class {string} is not immediately available', name => {
  session.holdReport(name);
});
Given('the report for class {string} indicates {int} enrolled students', (name, count) => {
  session.reportFor(name).totalEnrolled = count;
});
When('I close the performance report using {string}', method => {
  if (method === 'Close button') {
    cy.get(`${MODAL} .report-close-btn`).should('be.visible').click();
  } else if (method === 'Escape') {
    cy.press('Escape');
  } else {
    throw new Error(`Unknown close method: ${method}`);
  }
});
When('the requested performance report becomes available', () => session.releaseReport());
Then('I should remain at the {string} page', name => {
  cy.get(`[data-testid="${name.toLowerCase()}-tab"]`).should('have.class', 'active');
  if (name === 'Classes') cy.get('.classes-container').should('be.visible');
});
Then('the Report button for class {string} should have focus', name => {
  cy.get(reportButton(name)).should('be.focused');
});
Then('the report should show {string}', message => {
  cy.get(`${MODAL} .report-loading`).should('be.visible').and('have.text', message);
});
Then('no report summary should be displayed', () => cy.get(`${MODAL} .report-summary`).should('not.exist'));
Then('the loading message should no longer be displayed', () => cy.get(`${MODAL} .report-loading`).should('not.exist'));
Then('the status section should show {string}', message => {
  reportSection('Students by Status').should('contain.text', message);
});
Then('no pie chart should be displayed', () => {
  cy.get(`${MODAL} [data-testid="status-chart-pie"]`).should('not.exist');
  cy.get(`${MODAL} [data-testid="report-view-pie"]`).should('have.attr', 'aria-pressed', 'true');
});
