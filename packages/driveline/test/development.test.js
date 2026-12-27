const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  createApp,
  removeApp,
  startDriveline,
  getFreePort,
  getRootHtml,
  assertContains,
  waitFor,
} = require('./helpers');

describe('development', () => {
  let appDir;
  let server;
  let port;

  const get = (urlPath) => fetch(`http://localhost:${port}${urlPath}`);

  before(async () => {
    appDir = createApp();
    port = await getFreePort();
    server = await startDriveline(['dev', '--port', String(port)], appDir);
  });

  after(async () => {
    await server?.stop();
    if (appDir) {
      removeApp(appDir);
    }
  });

  it('renders the app on the server', async () => {
    const res = await get('/');
    const html = await res.text();

    assert.equal(res.status, 200);
    assertContains(getRootHtml(html), '<h1>Chunk content</h1>');
    assertContains(html, '<footer>after root</footer>');
  });

  it('serves the client bundle from the dev server', async () => {
    const html = await (await get('/')).text();
    const devServerUrl = `http://localhost:${port + 1}/dist/`;
    const match = html.match(/data-chunk="main" src="([^"]+)"/);

    assert.ok(match, 'main script tag is rendered');
    assert.ok(match[1].startsWith(devServerUrl), match[1]);

    const script = await fetch(match[1]);
    const source = await script.text();

    assert.equal(script.status, 200);
    assert.ok(source.includes('__webpack_hmr'), 'contains the hot client');
    // components are registered for fast refresh by react-refresh/babel
    assert.ok(
      source.includes('$Refresh$.register'),
      'registers components for fast refresh',
    );
  });

  it('renders changed files without a restart', async () => {
    const chunkFile = path.join(appDir, 'app', 'Chunk.js');

    fs.writeFileSync(
      chunkFile,
      fs
        .readFileSync(chunkFile, 'utf8')
        .replace('Chunk content', 'Changed content'),
    );

    await waitFor(async () => {
      const html = await (await get('/')).text();

      return getRootHtml(html)?.includes('<h1>Changed content</h1>');
    });
  });
});
