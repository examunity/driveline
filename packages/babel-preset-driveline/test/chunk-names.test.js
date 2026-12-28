const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const babel = require('@babel/core');
const preset = require('..');

const cwd = path.join(__dirname, 'app-root');

const transform = (filename, body, options = {}) =>
  babel.transformSync(`import lazy from 'driveline/lazy';\n${body}`, {
    cwd,
    filename: path.join(cwd, filename),
    babelrc: false,
    configFile: false,
    caller: { name: 'test', supportsDynamicImport: true },
    presets: [[preset, options]],
  }).code;

// Returns the name in the webpack comment and the one that chunkName() returns, which the server
// uses to find the chunk. Both must match.
const getChunkNames = (code) => [
  code.match(/webpackChunkName: "([^"]+)"/)?.[1],
  code.match(/chunkName\([^)]*\) \{\s*return "([^"]+)"/)?.[1],
];

const assertChunkName = (code, name) =>
  assert.deepEqual(getChunkNames(code), [name, name]);

describe('chunk names', () => {
  it('names relative imports by the path of the module', () => {
    const body = "export default lazy(() => import('./Home'));";

    assertChunkName(
      transform('app/views/sites/www.a.de/$home/index.ts', body),
      'views-sites-www-a-de-$home-Home',
    );
    assertChunkName(
      transform('app/views/sites/www.b.de/$home/index.ts', body),
      'views-sites-www-b-de-$home-Home',
    );
  });

  it('resolves parent folders and removes extensions', () => {
    assertChunkName(
      transform('app/views/a/index.ts', "lazy(() => import('../b/Page.tsx'));"),
      'views-b-Page',
    );
  });

  it('gives a module the same name for relative and root imports', () => {
    assertChunkName(
      transform('app/views/a/index.ts', "lazy(() => import('./Page'));"),
      'views-a-Page',
    );
    assertChunkName(
      transform('app/other.ts', "lazy(() => import('views/a/Page'));"),
      'views-a-Page',
    );
  });

  it('keeps names of modules in the root folder short', () => {
    assertChunkName(
      transform('app/App.js', "lazy(() => import('./Chunk'));"),
      'Chunk',
    );
  });

  it('respects the root option', () => {
    assertChunkName(
      transform('src/a/index.ts', "lazy(() => import('./Page'));", {
        root: './src',
      }),
      'a-Page',
    );
  });

  it('keeps existing chunk names', () => {
    assertChunkName(
      transform(
        'app/a/index.ts',
        'lazy(() => import(/* webpackChunkName: "custom" */ \'./Page\'));',
      ),
      'custom',
    );
  });

  it('does not name imports outside of lazy()', () => {
    const code = transform('app/a/index.ts', "import('./data');");

    assert.doesNotMatch(code, /webpackChunkName/);
  });
});
