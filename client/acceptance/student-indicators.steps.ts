import { After, AfterAll, BeforeAll, Given, setDefaultTimeout, Then, When } from '@cucumber/cucumber';
import { execFileSync } from 'child_process';
import express, { Express } from 'express';
import { mkdtempSync, rmSync } from 'fs';
import { Server } from 'http';
import { AddressInfo } from 'net';
import { tmpdir } from 'os';
import { join } from 'path';
import { Browser, BrowserContext, launch, Page } from 'puppeteer';
import { marinaIndicatorsApp } from '../../server/src/__tests__/support/studentIndicatorsFixture';

let buildDirectory: string | undefined;
let server: Server | undefined;
let browser: Browser;
let origin: string;
let scenarioApp: Express | undefined;
let context: BrowserContext | undefined;
let page: Page;

setDefaultTimeout(30000);

BeforeAll({ timeout: 150000 }, async () => {
  buildDirectory = mkdtempSync(join(tmpdir(), 'student-indicators-'));
  const app = express();
  app.use((req, res, next) => {
    if (scenarioApp) {
      scenarioApp(req, res, next);
    } else {
      next();
    }
  });
  app.use(express.static(buildDirectory));

  const listener = app.listen(0, '127.0.0.1');
  server = listener;
  await new Promise<void>((resolve, reject) => {
    listener.once('listening', resolve);
    listener.once('error', reject);
  });
  origin = `http://127.0.0.1:${(listener.address() as AddressInfo).port}`;
  execFileSync(process.execPath, [require.resolve('react-scripts/scripts/build')], {
    cwd: process.cwd(),
    env: { ...process.env, BUILD_PATH: buildDirectory, REACT_APP_API_URL: origin },
    timeout: 120000,
    stdio: 'inherit'
  });

  const headless = process.env.GUI_HEADLESS === '1';
  browser = await launch({
    headless,
    slowMo: headless ? 0 : 150,
    defaultViewport: { width: 1300, height: 900 }
  });
});

After(async () => {
  try {
    if (context && process.env.GUI_HEADLESS !== '1') {
      await new Promise<void>(resolve => setTimeout(resolve, 5000));
    }
    await context?.close();
  } finally {
    context = undefined;
    scenarioApp = undefined;
  }
});

AfterAll(async () => {
  try {
    await browser?.close();
  } finally {
    try {
      if (server?.listening) {
        const listener = server;
        await new Promise<void>((resolve, reject) => {
          listener.close(error => error ? reject(error) : resolve());
          listener.closeAllConnections();
        });
      }
    } finally {
      if (buildDirectory) rmSync(buildDirectory, { recursive: true, force: true });
    }
  }
});

interface IndicatorWorld {
  classLabel: string;
  classAverage: number | null;
  studentName: string;
  classId: string;
}

const parseAverage = (value: string) =>
  value === 'indisponível' ? null : Number(value.replace(',', '.'));

Given('a turma {string} tem média {string}', function (this: IndicatorWorld, label: string, average: string) {
  this.classLabel = label;
  this.classAverage = parseAverage(average);
});

Given('a aluna {string} tem média {string} e a contagem de matrículas anteriores na disciplina é {int}',
  function (this: IndicatorWorld, name: string, average: string, priorEnrollments: number) {
    const fixture = marinaIndicatorsApp(name, parseAverage(average), this.classAverage, priorEnrollments);
    this.studentName = name;
    this.classId = fixture.classId;
    scenarioApp = fixture.app;
  }
);

When('seleciono essa turma no filtro da aba {string}', async function (this: IndicatorWorld, tab: string) {
  
  // 1. Abrir a página
  context = await browser.createBrowserContext();
  page = await context.newPage();
  await page.goto(origin);

  // 2. Clicar na aba
  const tabSelector = `[data-testid="${tab.toLowerCase()}-tab"]`;
  await page.waitForSelector(tabSelector, { visible: true });
  await page.$eval(tabSelector, button => (button as HTMLButtonElement).click());
  
  // 3. Esperar a opção da turma e selecionar
  try {
    await page.waitForFunction((id, label) =>
      Array.from(document.querySelectorAll<HTMLOptionElement>('#classSelect option')).some(option =>
        option.value === id && option.textContent?.trim() === label
      ), { polling: 100, timeout: 12000 }, this.classId, this.classLabel);
  } catch (error) {
    const visibleText = await page.$eval('body', body => body.innerText);
    throw new Error(`Turma "${this.classLabel}" indisponível no filtro: ${String(error)}\n${visibleText}`);
  }
  await page.select('#classSelect', this.classId);
});

Then('a coluna {string} mostra {string} para a aluna',
  async function (this: IndicatorWorld, column: string, expected: string) {
    await page.waitForFunction((header, name, value) => {
      const table = document.querySelector('.evaluation-table');
      if (!table) return false;

      const headers = Array.from(table.querySelectorAll('thead th'));
      const index = headers.findIndex(cell => cell.textContent?.trim() === header);
      const studentRow = Array.from(table.querySelectorAll('tbody tr')).find(row =>
        row.querySelector('.student-name-cell')?.textContent?.trim() === name
      );
      return studentRow?.querySelectorAll('td')[index]?.textContent?.trim() === value;
    }, { polling: 100, timeout: 10000 }, column, this.studentName, expected);
  }
);
