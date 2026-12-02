// Node-side fixture tasks: no production persistence, no browser imports.
const path = require('node:path');
const fs = require('node:fs');

let session;
let server;

// Keep the browser origin stable even if Cypress reloads its runner.
// Each scenario still creates a fresh in-memory session.
const REPORT_E2E_PORT = 3006;

const tracing = process.env.REPORT_E2E_TRACE === '1';
function trace(message) {
  if (tracing) console.log(`[report-e2e] ${message}`);
}

function currentSession() {
  if (!session) throw new Error('Missing isolated report session');
  return session;
}

async function stop() {
  const listening = server;
  server = undefined;
  session = undefined;
  if (listening) {
    trace('Stopping isolated server');
    await new Promise((resolve, reject) => {
      listening.close(error => {
        trace(error ? `Server close failed: ${error.message}` : 'Server closed');
        if (error) reject(error);
        else resolve();
      });
      // Close keep-alive sockets so cleanup does not wait for a timeout.
      listening.closeAllConnections?.();
    });
  }
  return null;
}

async function start(withBrowser = false) {
  trace(`Starting session (browser=${withBrowser})`);
  await stop();
  const modulePath = path.resolve(__dirname,
    '../../server/dist/__tests__/support/reportServiceSession.js');
  if (!fs.existsSync(modulePath)) {
    throw new Error('Missing compiled report fixtures. Run npm run build --prefix server.');
  }
  const { ReportServiceSession } = require(modulePath);
  session = new ReportServiceSession();
  try {
    const result = withBrowser
      ? await session.startBrowserServer(
          path.resolve(__dirname, '../../client/build-report-e2e'),
          REPORT_E2E_PORT
        )
      : await session.startApiServer();
    server = result.server;
    if (tracing && withBrowser) {
      server.prependListener('request', (req, res) => {
        const label = `${req.method} ${req.url}`;
        trace(`HTTP ${label}`);
        res.once('finish', () => trace(`HTTP ${label} -> ${res.statusCode}`));
      });
    }
    trace(`Server ready at ${result.url}`);
    return result.url;
  } catch (error) {
    await stop();
    throw error;
  }
}

module.exports = {
  'report:start': () => start(),
  'report:startBrowser': () => start(true),
  'report:stop': stop,
  'report:trace'(message) {
    trace(message);
    return null;
  },
  'report:addClass'({ id, rows }) {
    trace(`Adding class ${id}`);
    currentSession().addClass(id, rows);
    return null;
  },
  'report:hasClass'(id) {
    return currentSession().hasClass(id);
  },
  'report:setGrades'({ id, rows }) {
    trace(`Setting grades for ${id}`);
    currentSession().setGrades(id, rows);
    return null;
  },
  'report:setConceptPoints'({ id, rows }) {
    currentSession().setConceptPoints(id, rows);
    return null;
  },
  'report:setGoalWeights'({ id, rows }) {
    currentSession().setGoalWeights(id, rows);
    return null;
  },
  // Bound service requests using the clock that generates report timestamps.
  'report:now': () => Date.now(),
  'report:snapshot'() {
    return currentSession().snapshot();
  }
};
