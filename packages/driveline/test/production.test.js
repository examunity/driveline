const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  createApp,
  removeApp,
  runDriveline,
  startDriveline,
  getFreePort,
  parseData,
  getRootHtml,
  assertContains,
  assertNotContains,
} = require('./helpers');

// Keep in sync with test/fixture/app/server.js
const SLOW_TEXT = `slow:${'x'.repeat(20000)}`;
const DATA = { message: '</script><script>alert(1)</script>' };

describe('production', () => {
  let appDir;
  let server;
  let baseUrl;

  const get = (urlPath, init) => fetch(`${baseUrl}${urlPath}`, init);

  before(async () => {
    appDir = createApp();

    const build = await runDriveline(['build'], appDir);
    assert.equal(build.code, 0, build.output);

    const port = await getFreePort();
    baseUrl = `http://localhost:${port}`;
    server = await startDriveline(['start', '--port', String(port)], appDir);
  });

  after(async () => {
    await server?.stop();
    if (appDir) {
      removeApp(appDir);
    }
  });

  describe('build', () => {
    it('writes the server bundle', () => {
      const bundle = path.join(
        appDir,
        '.driveline/prod/server/server-bundle.js',
      );
      assert.ok(fs.existsSync(bundle));
    });

    it('writes the client stats and manifest', () => {
      const clientDir = path.join(appDir, '.driveline/prod/client');

      for (const file of [
        'loadable-stats.json',
        'webpack-manifest.json',
        'webpack-stats.json',
      ]) {
        assert.ok(fs.existsSync(path.join(clientDir, file)), file);
      }
    });

    it('writes the client assets to public/dist', () => {
      const files = fs.readdirSync(path.join(appDir, 'public/dist'));

      assert.ok(files.some((file) => /^main-\w+\.js$/.test(file)));
      assert.ok(files.some((file) => /^Chunk-\w+\.chunk\.js$/.test(file)));
    });
  });

  describe('render without streaming', () => {
    let res;
    let html;

    before(async () => {
      res = await get('/');
      html = await res.text();
    });

    it('responds with html', () => {
      assert.equal(res.status, 200);
      assert.match(res.headers.get('content-type'), /^text\/html/);
    });

    it('renders the document around the root', () => {
      assertContains(html, /^<!DOCTYPE html>/);
      assertContains(html, /<title>Fixture title<\/title>/);
      assertContains(html, /<footer>after root<\/footer>/);
      assertContains(html, /<\/html>$/);
    });

    it('renders lazy components into the root', () => {
      assertContains(getRootHtml(html), /<h1>Chunk content<\/h1>/);
    });

    it('waits for suspended components and renders them inline', () => {
      const rootHtml = getRootHtml(html);

      assertContains(rootHtml, `<p id="slow">${SLOW_TEXT}</p>`);
      assertNotContains(html, /id="fallback"/);
      // React would outline large boundaries into hidden content swapped in by a script
      assertNotContains(html, /<template/);
      assertNotContains(html, /<div hidden/);
    });

    it('serializes data safely', () => {
      assertNotContains(html, DATA.message);
      assert.deepEqual(parseData(html), DATA);
    });

    it('adds script tags of the entry and lazy chunks', () => {
      assertContains(
        html,
        /<script async data-chunk="main" src="\/dist\/main-\w+\.js"/,
      );
      assertContains(
        html,
        /<script async data-chunk="Chunk" src="\/dist\/Chunk-\w+\.chunk\.js"/,
      );
    });

    it('serves the scripts', async () => {
      const [, src] = html.match(/src="(\/dist\/main-\w+\.js)"/);
      const script = await get(src);

      assert.equal(script.status, 200);
    });
  });

  describe('render with streaming', () => {
    let html;

    before(async () => {
      const res = await get('/?stream');
      html = await res.text();
    });

    it('renders the shell with the fallback into the root', () => {
      const rootHtml = getRootHtml(html);

      assertContains(rootHtml, '<h1>Chunk content</h1>');
      assertContains(rootHtml, '<p id="fallback">Loading</p>');
    });

    it('streams the suspended content after the document', () => {
      const htmlEndIndex = html.indexOf('</html>');
      const slowIndex = html.indexOf(`<p id="slow">${SLOW_TEXT}</p>`);

      assert.ok(slowIndex !== -1, 'suspended content is rendered');
      assert.ok(htmlEndIndex < slowIndex);
    });

    it('renders the document after the root completely', () => {
      assertContains(html, /<footer>after root<\/footer>/);
      assertContains(html, /<\/html>/);
      assert.deepEqual(parseData(html), DATA);
    });

    // React does not always write the shell in pipe(), e.g. when the root is a boundary
    // without fallback that resolves right away (like lazy() on its first render).
    it('renders into the root when the shell is written later', async () => {
      const quickHtml = await (await get('/?stream&quick&bare')).text();
      const rootHtml = getRootHtml(quickHtml);

      assertContains(rootHtml, '<h1>Chunk content</h1>');
      assertContains(rootHtml, `<p id="slow">${SLOW_TEXT}</p>`);
      assertContains(quickHtml, /<\/html>$/);
    });

    it('renders into the root when nothing suspends', async () => {
      const fastHtml = await (await get('/?stream&fast')).text();

      assertContains(getRootHtml(fastHtml), '<h1>Chunk content</h1>');
      assertContains(fastHtml, /<\/html>$/);
    });
  });

  it('renders an empty root without ssr', async () => {
    const html = await (await get('/?nossr')).text();

    assert.equal(getRootHtml(html), '');
    assertContains(html, /<footer>after root<\/footer>/);
    assertContains(html, /data-chunk="main"/);
  });

  it('renders the document without the root on shell errors', async () => {
    const res = await get('/?crash');
    const html = await res.text();

    assert.equal(res.status, 200);
    assert.equal(getRootHtml(html), '');
    assertContains(html, /<footer>after root<\/footer>/);
    assertContains(html, /<\/html>$/);
    assert.match(server.getOutput(), /Expected shell error/);
  });

  it('resolves data functions', async () => {
    const html = await (await get('/?datafn')).text();

    assert.deepEqual(parseData(html), { fromFunction: true });
  });

  it('lets the app send its own response', async () => {
    const res = await get('/favicon.ico');

    assert.equal(res.status, 404);
  });

  it('serves public files', async () => {
    const res = await get('/robots.txt');

    assert.equal(res.status, 200);
    assert.match(await res.text(), /User-agent/);
  });

  it('uses the middleware of server.config.js', async () => {
    const res = await get('/middleware');

    assert.equal(await res.text(), 'from middleware');
  });

  it('uses a separate server bundle per production hash', async () => {
    const res = await get('/', { headers: { 'x-bundle-hash': 'abc123' } });

    assert.equal(res.status, 200);
    assertContains(getRootHtml(await res.text()), '<h1>Chunk content</h1>');
    assert.ok(
      fs.existsSync(
        path.join(appDir, '.driveline/prod/server/server-bundle.abc123.js'),
      ),
    );
  });
});
