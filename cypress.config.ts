<<<<<<< HEAD
import { ChildProcess, spawn } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import * as path from 'node:path';
import { defineConfig } from 'cypress';
import createBundler from '@bahmutov/cypress-esbuild-preprocessor';
import { addCucumberPreprocessorPlugin } from '@badeball/cypress-cucumber-preprocessor';
import { createEsbuildPlugin } from '@badeball/cypress-cucumber-preprocessor/esbuild';

const serverDirectory = path.resolve(__dirname, 'server');
let testServer: ChildProcess | undefined;
let testDataDirectory: string | undefined;

async function startTestApi(): Promise<null> {
  if (testServer && testServer.exitCode === null && testServer.signalCode === null) {
    throw new Error('The isolated correlation API is already running.');
  }

  testDataDirectory = await mkdtemp(path.join(tmpdir(), 'correlation-cypress-'));
  await mkdir(path.join(testDataDirectory, 'data'));
  await writeFile(
    path.join(testDataDirectory, 'data/app-data.json'),
    JSON.stringify({ students: [], classes: [] })
  );
  testServer = spawn(process.execPath, [
    '-r',
    require.resolve('ts-node/register/transpile-only'),
    path.join(serverDirectory, 'src/index.ts')
  ], {
    cwd: testDataDirectory,
    env: {
      ...process.env,
      PORT: '3005',
      TS_NODE_COMPILER: path.join(serverDirectory, 'node_modules/typescript/lib/typescript.js'),
      TS_NODE_PROJECT: path.join(serverDirectory, 'tsconfig.json')
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  try {
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Timed out starting the correlation API.')), 15000);
      testServer?.once('error', error => {
        clearTimeout(timeout);
        reject(error);
      });
      testServer?.once('exit', code => {
        clearTimeout(timeout);
        reject(new Error(`Correlation API exited before startup (${code}).`));
      });
      testServer?.stdout?.on('data', data => {
        if (String(data).includes('Server running')) {
          clearTimeout(timeout);
          resolve();
        }
      });
      testServer?.stderr?.on('data', data => process.stderr.write(data));
    });
  } catch (error) {
    await stopTestApi();
    throw error;
  }

  return null;
}

async function stopTestApi(): Promise<null> {
  if (testServer && testServer.exitCode === null && testServer.signalCode === null) {
    await new Promise<void>(resolve => {
      testServer?.once('exit', () => resolve());
      testServer?.kill();
    });
  }
  testServer = undefined;

  if (testDataDirectory) {
    await rm(testDataDirectory, { recursive: true, force: true });
    testDataDirectory = undefined;
  }

  return null;
}
=======
import { defineConfig } from "cypress";
import createBundler from "@bahmutov/cypress-esbuild-preprocessor";
import { addCucumberPreprocessorPlugin } from "@badeball/cypress-cucumber-preprocessor";
import { createEsbuildPlugin } from "@badeball/cypress-cucumber-preprocessor/esbuild";
>>>>>>> origin/dev

export default defineConfig({
  component: {
    devServer: {
<<<<<<< HEAD
      framework: 'react',
      bundler: 'webpack'
    }
  },
  e2e: {
    baseUrl: 'http://localhost:3004',
    specPattern: 'cypress/e2e/**/*.feature',
    supportFile: false,
    async setupNodeEvents(on, config) {
      await addCucumberPreprocessorPlugin(on, config);
      on('task', {
        startTestApi,
        stopTestApi
      });
      on('after:run', stopTestApi);
      on(
        'file:preprocessor',
        createBundler({
          plugins: [createEsbuildPlugin(config)]
        })
      );
      return config;
    }
  }
});
=======
      framework: "react",
      bundler: "webpack",
    },
  },

  e2e: {
    baseUrl: "http://localhost:3004",

    specPattern: "cypress/e2e/**/*.feature",

    async setupNodeEvents(on, config) {
      await addCucumberPreprocessorPlugin(on, config);

      on(
        "file:preprocessor",
        createBundler({
          plugins: [createEsbuildPlugin(config)],
        })
      );

      return config;
    },
  },
});
>>>>>>> origin/dev
