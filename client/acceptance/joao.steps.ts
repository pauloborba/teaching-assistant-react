import { Given, When, Then, Before, After, BeforeAll, AfterAll, setDefaultTimeout, DataTable } from '@cucumber/cucumber';
import { launch, Browser, Page, ElementHandle } from 'puppeteer';
import express from 'express';
import { Server } from 'http';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { resolve, join } from 'path';
import assert from 'assert/strict';
import { createApp } from '../../server/src/app';
import { StudentSet } from '../../server/src/models/StudentSet';
import { Classes } from '../../server/src/models/Classes';
import { JsonFileRepository } from '../../server/src/persistence/JsonFileRepository';

// Acceptance tests of the grade import. Like the other profiles, every scenario
// starts its own server on a temporary data file and uses the production build
// of the client (run "npm run build" in client/ first), so the real data is never touched.

setDefaultTimeout(30000);
let browser: Browser;
let page: Page;
let apiServer: Server;
let staticServer: Server;
let directory: string;
let currentClassId = '';
let importRequested = false;
let evaluationsBeforeImport: unknown;
const createdClasses = new Set<string>();
const studentCpfs = new Map<string, string>();
const api = 'http://localhost:3005';
const site = 'http://localhost:3004';

const MODELS: Record<string, 'simple' | 'weighted' | 'concepts'> = {
  'Numérico de 0 a 10 sem pesos': 'simple',
  'Numérico de 0 a 10 com pesos': 'weighted',
  'Conceitos (MA, MPA, MANA)': 'concepts'
};

async function send(path: string, method = 'GET', body?: unknown) {
  const response = await fetch(api + path, { method,
    headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  assert.ok(response.ok, `${method} ${path}: ${response.status} ${response.ok ? '' : await response.text()}`);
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

/** "ESS - (2026/1)" is the class with topic ESS, year 2026 and semester 1. */
function parseClassName(label: string) {
  const match = /^(.+) - \((\d{4})\/(\d+)\)$/.exec(label);
  assert.ok(match, `Unexpected class name: ${label}`);
  return { topic: match[1], year: Number(match[2]), semester: Number(match[3]), id: `${match[1]}-${match[2]}-${match[3]}` };
}
async function ensureClass(label: string): Promise<string> {
  const { topic, year, semester, id } = parseClassName(label);
  if (!createdClasses.has(id)) {
    await send('/api/classes', 'POST', { topic, year, semester });
    createdClasses.add(id);
  }
  currentClassId = id;
  return id;
}
async function addStudent(classId: string, name: string, cpf: string) {
  const cleanCpf = cpf.replace(/\D/g, '');
  await send('/api/students', 'POST', { name, cpf: cleanCpf, email: `${name.toLowerCase()}@example.com` });
  await send(`/api/classes/${classId}/enroll`, 'POST', { studentCPF: cleanCpf });
  studentCpfs.set(name, cleanCpf);
}
const evaluationsOfClass = async () =>
  (await send(`/api/classes/${currentClassId}/enrollments`) as any[]).map(enrollment => enrollment.evaluations);

/** Opens the Evaluations tab with the class selected, where the import is. Runs once, at the first interaction. */
async function showImportScreen() {
  if (await page.$('[data-testid="grade-import"]')) return;
  await page.goto(site);
  await page.waitForSelector('[data-testid="evaluations-tab"]');
  await page.click('[data-testid="evaluations-tab"]');
  await page.waitForSelector('#classSelect');
  await page.waitForFunction(id => Array.from(document.querySelectorAll('#classSelect option')).some(o => (o as HTMLOptionElement).value === id), {}, currentClassId);
  await page.select('#classSelect', currentClassId);
  await page.waitForSelector('[data-testid="grade-import"]');
}

/** Writes a spreadsheet to disk and chooses it in the file field. */
async function chooseFile(name: string, content: string) {
  await showImportScreen();
  const path = join(directory, name);
  writeFileSync(path, content, 'utf8');
  const input = await page.$('[data-testid="grade-import-file"]') as unknown as ElementHandle<HTMLInputElement> | null;
  assert.ok(input, 'Campo de arquivo da importação não encontrado');
  await input.uploadFile(path);
  await page.waitForFunction(() => !(document.querySelector('[data-testid="grade-import-submit"]') as HTMLButtonElement).disabled);
}

/** CSV text of a Gherkin table; a cell holding the delimiter goes between quotes. */
function csvOf(table: DataTable, delimiter: string): string {
  const cell = (value: string) => value.includes(delimiter) ? `"${value}"` : value;
  return table.raw().map(row => row.map(cell).join(delimiter)).join('\n') + '\n';
}

/** A concept stays as it is; a number is sent as a number. */
const gradeValue = (grade: string) =>
  /^\d+([.,]\d+)?$/.test(grade) ? Number(grade.replace(',', '.')) : grade;

async function feedbackText(kind: 'status' | 'alert'): Promise<string> {
  const selector = '[data-testid="grade-import-feedback"]';
  await page.waitForSelector(selector);
  const { role, text } = await page.$eval(selector, el => ({ role: el.getAttribute('role'), text: el.textContent || '' }));
  assert.equal(role, kind, `Esperava uma mensagem do tipo "${kind}", mas a tela mostra "${role}": ${text}`);
  return text;
}

BeforeAll({ timeout: 60000 }, async () => {
  mkdirSync('reports', { recursive: true });
  staticServer = await listen(express().use(express.static(resolve('build'))), 3004);
  const headed = process.env.HEADED === '1';
  browser = await launch({
    headless: !headed,
    slowMo: headed ? 100 : 0,
    defaultViewport: headed ? null : undefined, // with a window, the page uses the real window size
    args: [
      ...(headed ? ['--window-size=1280,900'] : []),
      ...(process.env.PUPPETEER_NO_SANDBOX === '1' ? ['--no-sandbox'] : [])
    ]
  });
});
AfterAll(async () => {
  await browser?.close();
  await close(staticServer);
});
Before(async () => {
  currentClassId = '';
  importRequested = false;
  evaluationsBeforeImport = undefined;
  createdClasses.clear();
  studentCpfs.clear();
  directory = mkdtempSync(join(tmpdir(), 'joao-bdd-'));
  apiServer = await listen(createApp({ students: new StudentSet(), classes: new Classes(),
    repository: new JsonFileRepository(join(directory, 'app-data.json')) }), 3005);
  page = await browser.newPage();
  if (process.env.HEADED === '1') {
    page.setDefaultTimeout(20000); // with a window and slow motion, everything takes longer
    await page.bringToFront();     // makes sure this tab is the active one
  } else {
    page.setDefaultTimeout(8000);
    await page.setViewport({ width: 1280, height: 900 });
  }
});
After(async function ({ pickle, result }) {
  try {
    if (page) {
      if (process.env.HEADED === '1') await new Promise(done => setTimeout(done, 1500)); // lets the final screen be seen
      const screenshot = await page.screenshot({ path: `reports/${pickle.id}.png` as const, fullPage: true });
      await this.attach(Buffer.from(screenshot), 'image/png');
      await this.attach(`${pickle.name}: ${result?.status}`, 'text/plain');
      // Whatever the import did, the stored data must match what the server holds in memory.
      if (importRequested && currentClassId) {
        await new Promise<void>(done => setImmediate(done));
        const stored = JSON.parse(readFileSync(join(directory, 'app-data.json'), 'utf8'));
        assert.deepEqual(stored.classes[0].enrollments.map((e: any) => e.evaluations), await evaluationsOfClass());
      }
    }
  } finally {
    await page?.close();
    await close(apiServer);
    await new Promise<void>(done => setImmediate(done));
    rmSync(directory, { recursive: true, force: true });
  }
});

// ---- Background and arrangement. The data is arranged through the API before the screen is opened.
Given('estou na tela de importar notas', async () => {
  // The screen is opened at the first step that uses it: the next steps still create the data it shows.
});
Given('a turma {string} está configurada com o modelo de avaliação {string}', async (className: string, model: string) => {
  assert.ok(MODELS[model], `Modelo desconhecido: ${model}`);
  const classId = await ensureClass(className);
  await send(`/api/classes/${classId}/average-calculation-specification`, 'PUT',
    { model: MODELS[model], minimumAverageToPass: 7, minimumAverageForFinalExam: 3 });
});
Given('a turma {string} possui o aluno {string} com CPF {string} e o aluno {string} com CPF {string}',
  async (className: string, firstName: string, firstCpf: string, secondName: string, secondCpf: string) => {
    const classId = await ensureClass(className);
    await addStudent(classId, firstName, firstCpf);
    await addStudent(classId, secondName, secondCpf);
  });
Given('o aluno {string} possui a nota {string} na meta {string} da turma {string}',
  async (student: string, grade: string, goal: string, className: string) => {
    const classId = await ensureClass(className);
    await send(`/api/classes/${classId}/enrollments/${studentCpfs.get(student)}/evaluation`, 'PUT', { goal, grade: gradeValue(grade) });
  });

// ---- Choosing the spreadsheet
Given('seleciono a planilha {string} com as linhas:', async (name: string, table: DataTable) => {
  await chooseFile(name, csvOf(table, ','));
});
Given('seleciono a planilha {string} separada por {string} com as linhas:', async (name: string, delimiter: string, table: DataTable) => {
  await chooseFile(name, csvOf(table, delimiter));
});
Given('seleciono o arquivo {string}, que não é do tipo .csv', async (name: string) => {
  assert.ok(!name.toLowerCase().endsWith('.csv'));
  await chooseFile(name, 'cpf,Requirements\n123.456.789-00,8\n');
});
Given('seleciono uma planilha .csv com mais de 1MB', async () => {
  await chooseFile('grande.csv', 'cpf,Requirements\n' + '123.456.789-00,8\n'.repeat(70000));
});
Given(/^seleciono uma planilha \.csv (sem nenhum conteúdo|apenas com o cabeçalho)$/, async (content: string) => {
  await chooseFile('vazia.csv', content === 'sem nenhum conteúdo' ? '' : 'cpf,Requirements\n');
});

// ---- The action
When('solicito o preenchimento da tabela da turma {string}', async (className: string) => {
  assert.equal(parseClassName(className).id, currentClassId);
  importRequested = true;
  evaluationsBeforeImport = await evaluationsOfClass();
  await page.click('[data-testid="grade-import-submit"]');
  await page.waitForSelector('[data-testid="grade-import-feedback"]');
});

// ---- Outcomes
Then('o sistema mostra uma mensagem de confirmação de preenchimento', async () => {
  assert.match(await feedbackText('status'), /Import completed/);
});
Then('o sistema recusa a importação', async () => {
  await feedbackText('alert');
});
Then('exibe uma mensagem de erro de leitura da planilha', async () => {
  assert.match(await feedbackText('alert'), /could not be read/);
});
Then('exibe uma mensagem de erro informando que o CPF {string} não foi encontrado na turma', async (cpf: string) => {
  const message = await feedbackText('alert');
  assert.ok(message.includes(`CPF ${cpf} was not found in the class`), message);
});
Then('exibe uma mensagem de erro informando que a coluna {string} é obrigatória', async (column: string) => {
  const message = await feedbackText('alert');
  assert.ok(message.includes(`The column "${column}" is required`), message);
});
Then('exibe uma mensagem de erro sobre uma ou mais notas inválidas', async () => {
  assert.match(await feedbackText('alert'), /invalid grade/);
});
Then('exibe uma mensagem de erro informando que a nota não corresponde ao modelo de avaliação da turma', async () => {
  assert.match(await feedbackText('alert'), /does not match the average calculation model/);
});
Then('exibe uma mensagem de erro informando que a meta {string} não existe', async (goal: string) => {
  const message = await feedbackText('alert');
  assert.ok(message.includes(`The goal "${goal}" does not exist`), message);
});
Then('exibe uma mensagem de erro informando que o aluno com CPF {string} aparece mais de uma vez na planilha', async (cpf: string) => {
  const message = await feedbackText('alert');
  assert.ok(message.includes(`CPF ${cpf} appears more than once`), message);
});
Then('exibe uma mensagem de erro informando que a planilha é grande demais', async () => {
  assert.match(await feedbackText('alert'), /too large/);
});
Then('exibe uma mensagem de erro informando que a planilha está vazia', async () => {
  assert.match(await feedbackText('alert'), /The spreadsheet is empty/);
});
Then('nenhuma nota da turma {string} foi alterada', async (className: string) => {
  assert.equal(parseClassName(className).id, currentClassId);
  assert.deepEqual(await evaluationsOfClass(), evaluationsBeforeImport);
});
Then('na linha do aluno {string} vejo a nota {string} na meta {string}', async (student: string, grade: string, goal: string) => {
  const selector = `[aria-label="${student} — ${goal}"]`;
  try {
    await page.waitForFunction((selector, expected) => {
      const field = document.querySelector(selector) as HTMLInputElement | HTMLSelectElement | null;
      if (!field || field.value === '') return false;
      const isNumber = /^\d+([.,]\d+)?$/.test(expected);
      return isNumber
        ? Number(field.value.replace(',', '.')) === Number(expected.replace(',', '.'))
        : field.value === expected;
    }, { timeout: 5000 }, selector, grade);
  } catch {
    const shown = await page.$eval(selector, el => (el as HTMLInputElement).value).catch(() => 'campo não encontrado');
    assert.fail(`Esperava "${grade}" em ${student} / ${goal}, mas a tela mostra "${shown}"`);
  }
});
