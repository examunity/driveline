import ReactDOMServer from 'react-dom/server';
import { ChunkExtractor } from '@loadable/server';
import path from 'path';
import paths from '../config/paths';

const ROOT = Symbol('REACT_TRANSPORTER_ROOT');
const SCRIPTS = Symbol('REACT_TRANSPORTER_SCRIPTS');

const serialize = (data) => JSON.stringify(data).replace(/</g, '\\u003c');

function createHtml(loadableExtractor, data) {
  function html(strings, ...values) {
    return ({ onWrite, onRoot }) => {
      let buffer = '';

      for (let i = 0; i < strings.length; i += 1) {
        const string = strings[i];
        const value = values[i] || '';

        buffer += string;

        switch (value) {
          case ROOT: {
            buffer += '<div id="root">';
            onWrite(buffer);
            onRoot();
            buffer = '</div>';
            break;
          }
          case SCRIPTS: {
            if (data) {
              const serialized = serialize(
                typeof data === 'function' ? data() : data,
              );
              buffer += `<script>window.__DRIVELINE_DATA__ = ${serialized};</script>`;
            }
            buffer += loadableExtractor.getScriptTags();
            break;
          }
          default: {
            buffer += typeof value === 'function' ? value() : value;
          }
        }
      }

      onWrite(buffer);
    };
  }

  html.root = ROOT;
  html.scripts = SCRIPTS;

  return html;
}

// The html after the root must follow the shell that React writes into the root. React
// does not always write the shell in pipe(), e.g. not when the root is a Suspense boundary
// that resolves right after the shell is ready (like lazy() on its first render). So the
// html after the root is written after the first write of React (which writes the whole
// shell at once), or before React ends the response, if that comes first (since React
// 19.2 pipe() ends the response synchronously if the content is already complete).
function createDestination(res, writeAfterRoot) {
  let isAfterRootWritten = false;
  let isAfterRootScheduled = false;

  const flushAfterRoot = () => {
    if (!isAfterRootWritten) {
      isAfterRootWritten = true;
      writeAfterRoot();
    }
  };

  return new Proxy(res, {
    get(target, prop) {
      if (prop === 'write') {
        return (...args) => {
          const result = target.write(...args);

          if (!isAfterRootScheduled) {
            isAfterRootScheduled = true;
            setImmediate(flushAfterRoot);
          }

          return result;
        };
      }

      if (prop === 'end') {
        return (...args) => {
          flushAfterRoot();
          return target.end(...args);
        };
      }

      const value = Reflect.get(target, prop, target);

      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
}

export default (req, res) => {
  // define render, redirect and error function for hydrate function
  const render = (element, config) => {
    if (!config.document) {
      throw new Error('Driveline: "document" must be set on render() config.');
    }

    const entryFolder = process.env.NODE_ENV === 'development' ? 'dev' : 'prod';
    const statsFile = path.join(
      paths.appCache,
      entryFolder,
      'client',
      'loadable-stats.json',
    );
    const loadableExtractor = new ChunkExtractor({ statsFile });
    const root = loadableExtractor.collectChunks(element);

    const html = createHtml(loadableExtractor, config.data);
    const write = config.document(html);

    res.statusCode = 200;
    res.setHeader('content-type', 'text/html');

    if (!config.ssr) {
      write({
        onWrite(buffer) {
          res.write(buffer);
        },
        onRoot() {},
      });

      res.end();
      return;
    }

    let hasShellError = false;

    const writeDocument = (stream) => {
      let isRootReached = false;
      let afterRoot = '';

      write({
        onWrite(buffer) {
          if (isRootReached) {
            afterRoot += buffer;
          } else {
            res.write(buffer);
          }
        },
        onRoot() {
          isRootReached = true;
        },
      });

      stream.pipe(createDestination(res, () => res.write(afterRoot)));
    };

    const stream = ReactDOMServer.renderToPipeableStream(root, {
      // Without streaming, the whole page is complete when it is written. React
      // would still write some Suspense boundaries as fallback plus hidden
      // content that a script swaps in, so the html would show spinners
      // without JavaScript. Infinity writes all of them inline.
      progressiveChunkSize: config.stream ? undefined : Infinity,
      onShellReady() {
        if (!config.stream) {
          return;
        }

        writeDocument(stream);
      },
      onAllReady() {
        if (config.stream || hasShellError) {
          return;
        }

        writeDocument(stream);
      },
      onShellError() {
        hasShellError = true;

        // Do not server side render page after error and try again on client.
        write({
          onWrite(buffer) {
            res.write(buffer);
          },
          onRoot() {},
        });

        res.end();
      },
      onError(err) {
        console.error(err);
      },
    });
  };

  // get hydrate function and hydrate
  const hydrate = require('@@entry').default;

  hydrate({ render, req, res });
};
