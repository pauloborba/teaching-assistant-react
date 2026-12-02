import { Given, When, Then, Before, BeforeStep, After, BeforeAll, AfterAll, setDefaultTimeout } from '@cucumber/cucumber';
import { launch, Browser, Page } from 'puppeteer';
import express from 'express';
import { Server } from 'http';
import { mkdtempSync, readFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { resolve, join } from 'path';
import assert from 'assert/strict';
import { createApp } from '../../server/src/app';
import { StudentSet } from '../../server/src/models/StudentSet';
import { Classes } from '../../server/src/models/Classes';
import { JsonFileRepository } from '../../server/src/persistence/JsonFileRepository';
import { EVALUATION_GOALS, GRADES } from '../src/types/Evaluation';
import { AverageCalculationModel } from '../src/types/AverageCalculationSpecification';

setDefaultTimeout(15000);
let browser: Browser;
let page: Page;
let apiServer: Server;
let staticServer: Server;
let directory: string;
let actionStarted = false;
let stepType: string | undefined;
const apiPort = Number(process.env.FERNANDO_API_PORT || 3005);
const sitePort = Number(process.env.FERNANDO_SITE_PORT || 3004);
const api = `http://localhost:${apiPort}`;
const site = `http://localhost:${sitePort}`;
const classId = 'ESS-2026-1';
const classPath = `/api/classes/${classId}`;
const evaluationPath = `${classPath}/enrollments/12345678901/evaluation`;
const goals = [...EVALUATION_GOALS];

// Names used by the feature, mapped to the values of the site's model selector.
const MODELS: Record<string, AverageCalculationModel> = {
  'Numeric without weights': 'simple',
  'Numeric with weights': 'weighted',
  Concepts: 'concepts',
  'média simples': 'simple'
};

const COLORS: Record<string, { status: string; rgb: string }> = {
  verde: { status: 'approved', rgb: 'rgb(74, 222, 128)' },
  amarelo: { status: 'final', rgb: 'rgb(250, 204, 21)' },
  vermelho: { status: 'failed', rgb: 'rgb(248, 113, 113)' }
};

const quotedValues = (text: string): string[] =>
  Array.from(text.matchAll(/"([^"]+)"/g), match => match[1]);

// Compare numeric values, not how many decimal places the professor typed.
function gradeValue(text: string): number | string {
  if (text === '' || text === '-') return '-';
  if ((GRADES as readonly string[]).includes(text)) return text;
  const value = Number(text.replace(',', '.'));
  assert.ok(Number.isFinite(value), `Invalid numeric grade in the scenario or DOM: ${text}`);
  return value;
}

async function readRow(student: string) {
  const row = await page.$$eval('.student-row', (rows, args) => {
    const { student, goals } = args;
    const row = rows.find(row => row.querySelector('.student-name-cell')?.textContent === student);
    if (!row) return null;
    return {
      grades: goals.map(goal => {
        const field = row.querySelector(`[aria-label="${student} — ${goal}"]`) as HTMLInputElement | HTMLSelectElement | null;
        return field?.value ?? null;
      }),
      average: row.querySelector('[data-testid="numeric-average"]')?.textContent?.trim() ?? null
    };
  }, { student, goals });
  assert.ok(row, `Student row not found: ${student}`);
  assert.ok(row.grades.every(grade => grade !== null), 'One or more grade fields were not found');
  assert.notEqual(row.average, null, 'The average cell was not found');
  return { grades: row.grades.map(grade => gradeValue(grade!)), average: gradeValue(row.average!) };
}

async function expectRow(student: string, grades: string[], average: string) {
  const expected = { grades: grades.map(gradeValue), average: gradeValue(average) };
  // Wait for the GET after the grade update; the PUT response alone does not mean React has refreshed.
  await page.waitForFunction((student, goals, expected) => {
    const row = Array.from(document.querySelectorAll('.student-row'))
      .find(row => row.querySelector('.student-name-cell')?.textContent === student);
    if (!row) return false;
    const normalize = (text: string) => text === '' || text === '-' ? '-'
      : ['MA', 'MPA', 'MANA'].includes(text) ? text : Number(text.replace(',', '.'));
    const fields = goals.map(goal => row.querySelector(`[aria-label="${student} — ${goal}"]`) as HTMLInputElement | HTMLSelectElement | null);
    const averageCell = row.querySelector('[data-testid="numeric-average"]');
    if (fields.some(field => !field) || !averageCell) return false;
    return JSON.stringify({
      grades: fields.map(field => normalize(field!.value)),
      average: normalize(averageCell.textContent?.trim() ?? '')
    }) === JSON.stringify(expected);
  }, {}, student, goals, expected);
  assert.deepEqual(await readRow(student), expected);
}

async function configureModel(model: AverageCalculationModel, weights?: string[]) {
  await send(`${classPath}/average-calculation-specification`, 'PUT', {
    model,
    // Fixture defaults; color scenarios can explicitly replace both limits.
    minimumAverageToPass: 7,
    minimumAverageForFinalExam: 3,
    ...(model === 'weighted' && {
      goalWeights: Object.fromEntries(goals.map((goal, index) => [goal, weights ? Number(weights[index]) : index === 5 ? 5 : 1]))
    })
  });
  await openEvaluations();
  assert.equal(await page.$eval('#averageType', el => (el as HTMLSelectElement).value), model);
}

async function send(path: string, method = 'GET', body?: unknown) {
  const response = await fetch(api + path, { method,
    headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  assert.ok(response.ok, `${method} ${path}: ${response.status} ${await (!response.ok ? response.text() : Promise.resolve(''))}`);
  return response.status === 204 ? undefined : response.json();
}
const listen = (app: express.Express, port: number) => new Promise<Server>((resolveServer, reject) => {
  const server = app.listen(port, () => resolveServer(server));
  server.once('error', reject);
});
const close = (server?: Server) => new Promise<void>((done, reject) => {
  if (!server) { done(); return; }
  server.close(error => error ? reject(error) : done());
  server.closeAllConnections();
});
async function openEvaluations() {
  await page.goto(site);
  await page.waitForSelector('[data-testid="evaluations-tab"]');
  await page.click('[data-testid="evaluations-tab"]');
  await page.waitForSelector('#classSelect');
  await page.waitForFunction(id => Array.from(document.querySelectorAll('#classSelect option')).some(o => (o as HTMLOptionElement).value === id), {}, classId);
  await page.select('#classSelect', classId);
  await page.waitForFunction(() => Array.from(document.querySelectorAll('.student-name-cell')).some(cell => cell.textContent === 'Marina'));
}
async function waitReady() {
  await page.waitForFunction(() => {
    const input = document.querySelector('#averageType') as HTMLSelectElement | null;
    return input && !input.disabled && !!document.querySelector('[data-testid="numeric-average"]');
  });
}
BeforeAll({ timeout: 60000 }, async () => {
  staticServer = await listen(express().use(express.static(resolve(process.env.FERNANDO_BUILD_PATH || 'build'))), sitePort);
  browser = await launch({ headless: true, args: process.env.PUPPETEER_NO_SANDBOX === '1' ? ['--no-sandbox'] : [] });
});
AfterAll(async () => {
  await browser?.close();
  await close(staticServer);
});
Before(async () => {
  actionStarted = false;
  stepType = undefined;
  directory = mkdtempSync(join(tmpdir(), 'fernando-bdd-'));
  apiServer = await listen(createApp({ students: new StudentSet(), classes: new Classes(),
    repository: new JsonFileRepository(join(directory, 'app-data.json')) }), apiPort);
  page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  await send('/api/students', 'POST', { name: 'Marina', cpf: '12345678901', email: 'marina@example.com' });
  await send('/api/classes', 'POST', { topic: 'ESS', year: 2026, semester: 1 });
  await send(`${classPath}/enroll`, 'POST', { studentCPF: '12345678901' });
});
BeforeStep(({ pickleStep }) => {
  stepType = pickleStep.type;
});
After(async function ({ pickle, result }) {
  try {
    if (page) {
      const screenshot = await page.screenshot({ fullPage: true });
      await this.attach(Buffer.from(screenshot), 'image/png');
      await this.attach(`${pickle.name}: ${result?.status}`, 'text/plain');
      // Confirm persistence really contains the grade entered through the GUI.
      if (actionStarted) {
        await new Promise<void>(done => setImmediate(done));
        const stored = JSON.parse(readFileSync(join(directory, 'app-data.json'), 'utf8'));
        const live = await send(`${classPath}/enrollments`);
        assert.deepEqual(stored.classes[0].enrollments[0].evaluations, live[0].evaluations);
        const liveClasses = await send('/api/classes');
        const liveClass = liveClasses.find((classObj: { id: string }) => classObj.id === classId);
        assert.deepEqual(stored.classes[0].averageCalculationSpecification, liveClass.averageCalculationSpecification);
      }
    }
  } finally {
    await page?.close();
    await close(apiServer);
    await new Promise<void>(done => setImmediate(done));
    rmSync(directory, { recursive: true, force: true });
  }
});
Given('estou na página {string} na turma {string}', async (name: string, className: string) => {
  assert.equal(name, 'Evaluations'); assert.equal(className, 'ESS - (2026/1)');
  await openEvaluations();
});
async function configuredModel(type: string) {
  assert.ok(Object.prototype.hasOwnProperty.call(MODELS, type), `Unknown model: ${type}`);
  await configureModel(MODELS[type]);
}
Given('a turma está configurada com o tipo de média {string}', configuredModel);
// Also accepts the wording used by earlier scenarios.
Given('a opção {string} está selecionada', configuredModel);

Given('o limiar de aprovação é {string} e o limiar para a final é {string}', async (passing: string, finalExam: string) => {
  const classes = await send('/api/classes');
  const specification = classes.find((classObj: { id: string }) => classObj.id === classId).averageCalculationSpecification;
  assert.ok(specification.model, 'Configure the class model before its thresholds');
  await send(`${classPath}/average-calculation-specification`, 'PUT', {
    model: specification.model,
    minimumAverageToPass: Number(passing),
    minimumAverageForFinalExam: Number(finalExam),
    ...(specification.model === 'weighted' && { goalWeights: specification.goalWeights })
  });
  await openEvaluations();
  assert.equal(await page.$eval('#passingAverage', el => Number((el as HTMLInputElement).value)), Number(passing));
  assert.equal(await page.$eval('#finalExamAverage', el => Number((el as HTMLInputElement).value)), Number(finalExam));
});

Given(/^os pesos são (.+) nas metas (.+?)\s*,?\s*respectivamente$/, async (weightsText: string, goalsText: string) => {
  const weights = quotedValues(weightsText);
  assert.equal(weights.length, goals.length, 'Expected one weight for each of the six goals');
  assert.deepEqual(quotedValues(goalsText), goals);
  assert.equal(await page.$eval('#averageType', el => (el as HTMLSelectElement).value), 'weighted');
  await configureModel('weighted', weights);
  const displayed = await page.$$eval('[id^="goalWeight-"]', fields => fields.map(field => Number((field as HTMLInputElement).value)));
  assert.deepEqual(displayed, weights.map(Number));
});
Given('nenhuma opção está selecionada no campo {string}', async (label: string) => {
  assert.equal(label, 'Tipo de Média');
  assert.ok(await page.$('#averageType'), 'Campo Tipo de Média não encontrado em Evaluations');
  assert.equal(await page.$eval('#averageType', el => (el as HTMLSelectElement).value), '');
});
const rowPattern = /^na linha da aluna "([^"]+)" vejo (as notas|os conceitos) (.+) nas metas (.+?)\s*,?\s*respectivamente e média "([^"]+)"$/;
// Cucumber shares definitions between Given and Then. Inspect the step type so
// that only a Given prepares data; a Then exclusively checks the rendered DOM.
Given(rowPattern, async (student: string, kind: string, gradesText: string, goalsText: string, mean: string) => {
  assert.equal(student, 'Marina');
  const grades = quotedValues(gradesText);
  assert.equal(grades.length, goals.length, 'Expected six grades/concepts');
  assert.deepEqual(quotedValues(goalsText), goals);
  const model = await page.$eval('#averageType', el => (el as HTMLSelectElement).value);
  assert.equal(kind, model === 'concepts' ? 'os conceitos' : 'as notas');
  if (stepType === 'Context') {
    for (const [i, grade] of grades.entries()) {
      if (grade === '-') continue;
      await send(evaluationPath, 'PUT', { goal: goals[i], grade: model === 'concepts' ? grade : Number(grade) });
    }
    await openEvaluations();
  } else {
    assert.equal(stepType, 'Outcome', 'Grades may only be prepared in a Given step');
  }
  await expectRow(student, grades, mean);
});
async function changeGrade(grade: string, goal: string) {
  actionStarted = true;
  await waitReady();
  assert.ok(goals.includes(goal as typeof goals[number]), `Unknown goal: ${goal}`);
  const selector = `[aria-label="Marina — ${goal}"]`;
  const isSelect = await page.$eval(selector, el => el.tagName === 'SELECT');
  const saved = page.waitForResponse(r => r.url().endsWith('/evaluation') && r.request().method() === 'PUT');
  const reloaded = page.waitForResponse(r => r.url().endsWith('/api/classes') && r.request().method() === 'GET');
  if (isSelect) {
    await page.select(selector, grade);
  } else {
    await page.click(selector, { clickCount: 3 });
    await page.keyboard.press('Backspace');
    if (grade !== '') await page.type(selector, grade);
    await page.keyboard.press('Enter');
  }
  const response = await saved;
  assert.ok(response.ok(), `Grade update rejected: ${response.status()} ${await response.text()}`);
  assert.ok((await reloaded).ok(), 'Could not reload the class after updating the grade');
  await waitReady();
}
When(/^registro (?:a nota|o conceito) "([^"]+)" na meta "([^"]+)"$/, changeGrade);
When('apago a nota na meta {string}', async (goal: string) => {
  await changeGrade('', goal);
});

When('altero o limiar para a final para {string}', async (value: string) => {
  actionStarted = true;
  await page.click('#finalExamAverage', { clickCount: 3 });
  await page.keyboard.press('Backspace');
  await page.type('#finalExamAverage', value);
  const saved = page.waitForResponse(response => response.url().endsWith('/average-calculation-specification') && response.request().method() === 'PUT');
  const reloaded = page.waitForResponse(response => response.url().endsWith('/api/classes') && response.request().method() === 'GET');
  await page.click('[data-testid="save-average-calculation"]');
  const response = await saved;
  assert.ok(response.ok(), `Threshold update rejected: ${response.status()} ${await response.text()}`);
  assert.ok((await reloaded).ok(), 'Could not reload the class after updating the threshold');
  await waitReady();
});
Then('eu continuo na página {string} na turma {string}', async (name: string, className: string) => {
  assert.equal(name, 'Evaluations'); assert.equal(className, 'ESS - (2026/1)');
  assert.equal(await page.$eval('#classSelect', el => (el as HTMLSelectElement).value), classId);
  assert.equal(await page.$eval('.evaluation-section h3', el => el.textContent), name);
});
Then('eu vejo uma mensagem de aviso sobre o tipo de média', async () => {
  await page.waitForSelector('[role="alert"]');
  assert.match(await page.$eval('[role="alert"]', el => el.textContent || ''), /Tipo de Média/);
});
async function expectAverageColor(student: string, rgb: string) {
  await page.waitForFunction((name, expected) => {
    const row = Array.from(document.querySelectorAll('.student-row'))
      .find(row => row.querySelector('.student-name-cell')?.textContent === name);
    const cell = row?.querySelector('[data-testid="numeric-average"]');
    return cell && getComputedStyle(cell).backgroundColor === expected;
  }, {}, student, rgb);
  const actual = await page.$$eval('.student-row', (rows, name) => {
    const cell = rows.find(row => row.querySelector('.student-name-cell')?.textContent === name)
      ?.querySelector('[data-testid="numeric-average"]');
    return cell ? getComputedStyle(cell).backgroundColor : null;
  }, student);
  assert.equal(actual, rgb);
}

Then(/^o campo "([^"]+)" da aluna "([^"]+)" não está colorid[oa]$/, async (field: string, student: string) => {
  assert.equal(field, 'média');
  await expectAverageColor(student, 'rgb(255, 255, 255)');
});
Then('o campo {string} da aluna {string} está colorido de {word}', async (field: string, student: string, color: string) => {
  assert.equal(field, 'média');
  assert.ok(Object.prototype.hasOwnProperty.call(COLORS, color), `Unknown color: ${color}`);
  await expectAverageColor(student, COLORS[color].rgb);
});
Then('abaixo das linhas dos alunos tem a legenda das cores', async () => {
  assert.ok(await page.$('[data-testid="average-legend"]'), 'Legenda das cores não encontrada abaixo da tabela');
  const below = await page.evaluate(() => document.querySelector('[data-testid="average-legend"]')!.getBoundingClientRect().top >= document.querySelector('.evaluation-table')!.getBoundingClientRect().bottom);
  assert.ok(below);
});
Then('a cor {word} tem a informação {string}', async (color: string, label: string) => {
  assert.ok(Object.prototype.hasOwnProperty.call(COLORS, color), `Unknown color: ${color}`);
  const { status, rgb } = COLORS[color];
  const value = await page.$eval(`[data-testid="average-legend"] .average-${status}`, el => ({ text: el.textContent, background: getComputedStyle(el).backgroundColor }));
  assert.deepEqual(value, { text: label, background: rgb });
});
