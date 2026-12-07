import * as fs from 'fs';
import * as path from 'path';
import { createApp } from './app';
import { StudentSet } from './models/StudentSet';
import { Classes } from './models/Classes';
import { JsonFileRepository } from './persistence/JsonFileRepository';
import { SettableClock } from './services/Clock';
import { ConsoleMailer, RecordingMailer } from './services/Mailer';
import { createMailer } from './services/SmtpMailer';

/**
 * Composition root: creates the collections, loads the persisted state and
 * starts the HTTP server.
 *
 * The port comes from the PORT environment variable (set by hosting
 * services and by the root package.json scripts); 3005 is the default.
 *
 * DATA_FILE sets where the state is kept (./data/app-data.json by default).
 * ENABLE_TEST_ROUTES=true starts the server for the acceptance tests: it
 * then exposes PUT /api/test/clock, which fixes the date taken as today.
 * `npm run dev:acceptance` sets both, keeping the tests' data apart.
 *
 * Emails are delivered through the SMTP server set by SMTP_HOST, SMTP_PORT,
 * SMTP_SECURE, SMTP_USER, SMTP_PASS and MAIL_FROM (see .env.example); without
 * SMTP_HOST they are only written to the console. In acceptance test mode
 * they are never delivered: they are kept for the tests to check.
 *
 * Any of these variables can also be written in a .env file in the server
 * directory; the ones already set in the environment take precedence.
 */
loadEnvFile('.env');

const PORT = Number(process.env.PORT) || 3005;

const students = new StudentSet();
const classes = new Classes();
const repository = new JsonFileRepository(path.resolve(process.env.DATA_FILE || './data/app-data.json'));
repository.load(students, classes);

const acceptanceTestMode = process.env.ENABLE_TEST_ROUTES === 'true';
const testClock = acceptanceTestMode ? new SettableClock() : undefined;
const testMailer = acceptanceTestMode ? new RecordingMailer(new ConsoleMailer()) : undefined;
const mailer = testMailer ?? createMailer(process.env);

createApp({ students, classes, repository, testClock, mailer, testMailer }).listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}${testClock ? ' (acceptance test mode)' : ''}`);
});

/** Loads the variables of an env file, if it exists, without overriding the ones already set. */
function loadEnvFile(file: string): void {
  // process.loadEnvFile exists from Node 20.12 on
  const load = (process as unknown as { loadEnvFile?: (path: string) => void }).loadEnvFile;
  if (!fs.existsSync(file) || typeof load !== 'function') {
    return;
  }
  const alreadySet = { ...process.env };
  load(file);
  Object.assign(process.env, alreadySet);
}
