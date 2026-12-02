// Node-side fixture tasks: no production persistence, no browser imports.
const path = require('node:path');
const fs = require('node:fs');

let session;
let server;

function currentSession() {
  if (!session) throw new Error('Missing isolated report session');
  return session;
}

async function stop() {
  const listening = server;
  server = undefined;
  session = undefined;
  if (listening) {
    await new Promise((resolve, reject) => {
      listening.close(error => error ? reject(error) : resolve());
      // Close keep-alive sockets so cleanup does not wait for a timeout.
      listening.closeAllConnections?.();
    });
  }
  return null;
}

async function start() {
  await stop();
  const modulePath = path.resolve(__dirname,
    '../../server/dist/__tests__/support/reportServiceSession.js');
  if (!fs.existsSync(modulePath)) {
    throw new Error('Missing compiled report fixtures. Run npm run build --prefix server.');
  }
  const { ReportServiceSession } = require(modulePath);
  session = new ReportServiceSession();
  try {
    const result = await session.startApiServer();
    server = result.server;
    return result.url;
  } catch (error) {
    await stop();
    throw error;
  }
}

module.exports = {
  'report:start': start,
  'report:stop': stop,
  'report:addClass'({ id, rows }) {
    currentSession().addClass(id, rows);
    return null;
  },
  'report:hasClass'(id) {
    return currentSession().hasClass(id);
  },
  'report:setGrades'({ id, rows }) {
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
  'report:snapshot'() {
    return currentSession().snapshot();
  }
};
