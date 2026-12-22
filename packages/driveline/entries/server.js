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

// Since React 19.2 pipe() ends the destination synchronously if the content is already
// complete, which would drop the html after the root. So the response is only ended
// after both React and the html after the root have been written.
function createDestination(res) {
  let pendingEnds = 2;

  const end = () => {
    pendingEnds -= 1;

    if (pendingEnds === 0) {
      res.end();
    }
  };

  const destination = new Proxy(res, {
    get(target, prop) {
      if (prop === 'end') {
        return end;
      }

      const value = Reflect.get(target, prop, target);

      return typeof value === 'function' ? value.bind(target) : value;
    },
  });

  return { destination, end };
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
      const { destination, end } = createDestination(res);

      write({
        onWrite(buffer) {
          res.write(buffer);
        },
        onRoot() {
          stream.pipe(destination);
        },
      });

      end();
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
        // eslint-disable-next-line no-console
        console.error(err);
      },
    });
  };

  // get hydrate function and hydrate
  // eslint-disable-next-line global-require, import/no-unresolved, import/no-dynamic-require
  const hydrate = require('@@entry').default;

  hydrate({ render, req, res });
};
