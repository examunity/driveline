const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');

const drivelineBin = path.join(__dirname, '..', 'bin', 'driveline.js');
const fixtureDir = path.join(__dirname, 'fixture');
// node_modules of the workspace root, which contains react, the babel preset and
// driveline itself (linked by the workspace)
const workspaceNodeModules = path.join(
  __dirname,
  '..',
  '..',
  '..',
  'node_modules',
);

// Copy the fixture app to a temp directory, so that build output does not end up in
// the repository and test files can build in parallel.
function createApp() {
  // The native realpath resolves short (8.3) path names on Windows.
  const tmpDir = fs.realpathSync.native(os.tmpdir());
  const appDir = fs.mkdtempSync(path.join(tmpDir, 'driveline-test-'));

  fs.cpSync(fixtureDir, appDir, { recursive: true });
  // A junction does not need extra permissions on Windows and is a symlink elsewhere.
  fs.symlinkSync(
    workspaceNodeModules,
    path.join(appDir, 'node_modules'),
    'junction',
  );

  return appDir;
}

function removeApp(appDir) {
  // Remove the link first, so that the linked node_modules are never touched.
  fs.unlinkSync(path.join(appDir, 'node_modules'));
  fs.rmSync(appDir, { recursive: true, force: true });
}

function spawnDriveline(args, cwd) {
  const env = { ...process.env };
  delete env.NODE_ENV;

  const child = spawn(process.execPath, [drivelineBin, ...args], { cwd, env });

  let output = '';
  child.stdout.on('data', (chunk) => {
    output += chunk;
  });
  child.stderr.on('data', (chunk) => {
    output += chunk;
  });

  return { child, getOutput: () => output };
}

// Run a command that exits by itself, e.g. build.
function runDriveline(args, cwd) {
  const { child, getOutput } = spawnDriveline(args, cwd);

  return new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('exit', (code) => {
      resolve({ code, output: getOutput() });
    });
  });
}

// Run a command that starts a server and resolve when it accepts requests.
function startDriveline(args, cwd, { timeout = 120000 } = {}) {
  const { child, getOutput } = spawnDriveline(args, cwd);

  const exited = new Promise((resolve) => {
    child.on('exit', resolve);
  });

  const stop = async () => {
    if (child.exitCode === null && child.signalCode === null) {
      child.kill();
    }
    await exited;
  };

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      stop();
      reject(new Error(`Server did not start in time:\n${getOutput()}`));
    }, timeout);

    child.stdout.on('data', () => {
      if (getOutput().includes('App server running')) {
        clearTimeout(timer);
        resolve({ stop, getOutput });
      }
    });

    exited.then((code) => {
      clearTimeout(timer);
      reject(new Error(`Server exited with code ${code}:\n${getOutput()}`));
    });
  });
}

function isPortFree(port) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', () => resolve(false));
    server.listen(port, 'localhost', () => {
      server.close(() => resolve(true));
    });
  });
}

// Find a free port, where the next port is free too (used by the dev server).
async function getFreePort() {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const port = 20000 + Math.floor(Math.random() * 40000);

    if ((await isPortFree(port)) && (await isPortFree(port + 1))) {
      return port;
    }
  }

  throw new Error('No free port found');
}

// Read the data that the server.js of the fixture serializes into the page.
function parseData(html) {
  const match = html.match(
    /<script>window\.__DRIVELINE_DATA__ = (.*?);<\/script>/,
  );

  return match ? JSON.parse(match[1]) : undefined;
}

// Get the html inside <div id="root">, which is followed by the footer in the fixture.
function getRootHtml(html) {
  const match = html.match(/<div id="root">([\s\S]*?)<\/div>\s*<footer>/);

  return match ? match[1] : undefined;
}

const matches = (html, pattern) =>
  typeof pattern === 'string' ? html.includes(pattern) : pattern.test(html);

const describePattern = (pattern) =>
  typeof pattern === 'string' && pattern.length > 100
    ? `${pattern.slice(0, 100)}... (${pattern.length} characters)`
    : String(pattern);

// Like assert.match, but does not print the whole (large) page on failure.
function assertContains(html, pattern) {
  assert.ok(
    typeof html === 'string' && matches(html, pattern),
    `Expected html to contain ${describePattern(pattern)}`,
  );
}

function assertNotContains(html, pattern) {
  assert.ok(
    !matches(html, pattern),
    `Expected html not to contain ${describePattern(pattern)}`,
  );
}

async function waitFor(check, { timeout = 30000, interval = 250 } = {}) {
  const start = Date.now();

  for (;;) {
    if (await check()) {
      return;
    }
    if (Date.now() - start > timeout) {
      throw new Error('Condition not met in time');
    }

    await new Promise((resolve) => {
      setTimeout(resolve, interval);
    });
  }
}

module.exports = {
  createApp,
  removeApp,
  runDriveline,
  startDriveline,
  getFreePort,
  parseData,
  getRootHtml,
  assertContains,
  assertNotContains,
  waitFor,
};
