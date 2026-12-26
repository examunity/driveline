import React, { ReactNode } from 'react';
import type { Request, Response } from 'express';
import App from './App';

const locale = 'en';
const isCrawler = false;

type DocumentWriter = (callbacks: {
  onWrite: (buffer: string) => void;
  onRoot: () => void;
}) => void;

type Html = {
  (strings: TemplateStringsArray, ...values: unknown[]): DocumentWriter;
  root: symbol;
  scripts: symbol;
};

type DrivelineServer = {
  req: Request;
  res: Response;
  render: (
    element: ReactNode,
    options: {
      ssr: boolean;
      stream: boolean;
      document(html: Html): DocumentWriter;
    },
  ) => void;
};

export default ({ req, res, render }: DrivelineServer) => {
  if (req.url === '/favicon.ico') {
    res.status(404).end();
    return;
  }

  render(<App />, {
    ssr: true,
    stream: !isCrawler,
    document(html) {
      return html`<!DOCTYPE html>
        <html lang="${locale}">
          <head>
            <meta charset="utf-8" />
            <meta
              name="viewport"
              content="width=device-width, initial-scale=1"
            />

            <title>Driveline App</title>
          </head>
          <body>
            <!-- root -->
            ${html.root}

            <!-- scripts -->
            ${html.scripts}
          </body>
        </html>`;
    },
  });
};
