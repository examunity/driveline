import React from 'react';
import App from './App';

// Larger than React's default progressiveChunkSize (12800 bytes), so that React
// would outline the boundary if driveline did not disable that without streaming.
export const SLOW_TEXT = `slow:${'x'.repeat(20000)}`;

export const DATA = { message: '</script><script>alert(1)</script>' };

const createSlowPromise = () =>
  new Promise((resolve) => {
    setTimeout(() => resolve(SLOW_TEXT), 100);
  });

// A promise that resolves in a microtask suspends only briefly, like lazy() on its first render.
const getPromise = (query) => {
  if ('crash' in query || 'fast' in query) {
    return null;
  }
  if ('quick' in query) {
    return Promise.resolve(SLOW_TEXT);
  }
  return createSlowPromise();
};

export default ({ req, res, render }) => {
  const { query } = req;

  if (req.path === '/favicon.ico') {
    res.status(404).end();
    return;
  }

  render(
    <App
      promise={getPromise(query)}
      crash={'crash' in query}
      bare={'bare' in query}
    />,
    {
      ssr: !('nossr' in query),
      stream: 'stream' in query,
      data: 'datafn' in query ? () => ({ fromFunction: true }) : DATA,
      document(html) {
        return html`<!DOCTYPE html>
          <html lang="en">
            <head>
              <title>${() => 'Fixture title'}</title>
            </head>
            <body>
              ${html.root}
              <footer>after root</footer>
              ${html.scripts}
            </body>
          </html>`;
      },
    },
  );
};
