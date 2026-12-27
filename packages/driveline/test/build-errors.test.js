const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createApp, removeApp, runDriveline } = require('./helpers');

describe('build with compile errors', () => {
  let appDir;

  before(() => {
    appDir = createApp();
    fs.writeFileSync(
      path.join(appDir, 'app', 'Chunk.js'),
      'export default function Chunk() { return <h1>broken</h1 }\n',
    );
  });

  after(() => {
    if (appDir) {
      removeApp(appDir);
    }
  });

  for (const args of [
    ['build'],
    ['build', '--client-only'],
    ['build', '--server-only'],
  ]) {
    it(`exits with an error code (${args.join(' ')})`, async () => {
      const { code, output } = await runDriveline(args, appDir);

      assert.equal(code, 1, output);
      assert.match(output, /ERROR/);
    });
  }
});
