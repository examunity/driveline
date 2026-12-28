const path = require('path');

const LAZY_MODULE = 'driveline/lazy';

// Same normalization as @loadable/babel-plugin uses for its chunk names
const toChunkName = (modulePath) =>
  modulePath
    .replace(/^[./\\]+|\.(js|jsx|ts|tsx)$/g, '')
    .replace(/[^a-zA-Z0-9_!§$()=\-^°]+/g, '-')
    .replace(/^-|-$/g, '');

// Names the chunks of relative lazy() imports by the path of the module (relative to the root).
// @loadable/babel-plugin names them by the request, so that all lazy(() => import('./Home')) of an
// app have the same name and webpack merges them into one chunk. It keeps existing chunk names, so
// this plugin must run before it.
module.exports = ({ types: t }, { root = './app' }) => ({
  name: 'driveline-chunk-names',
  visitor: {
    Program: {
      enter(programPath, state) {
        const { filename, cwd } = state;

        if (!filename) {
          return;
        }

        const lazyNames = programPath.node.body
          .filter(
            (node) =>
              t.isImportDeclaration(node) && node.source.value === LAZY_MODULE,
          )
          .flatMap((node) => node.specifiers)
          .filter((specifier) => t.isImportDefaultSpecifier(specifier))
          .map((specifier) => specifier.local.name);

        if (lazyNames.length === 0) {
          return;
        }

        const addChunkName = (importPath) => {
          const [request] = importPath.parent.arguments;

          if (
            !t.isStringLiteral(request) ||
            !/^\.\.?(\/|$)/.test(request.value)
          ) {
            return;
          }

          const comments = request.leadingComments || [];

          if (
            comments.some(({ value }) => value.includes('webpackChunkName'))
          ) {
            return;
          }

          const modulePath = path.relative(
            path.resolve(cwd, root),
            path.resolve(path.dirname(filename), request.value),
          );

          t.addComment(
            request,
            'leading',
            ` webpackChunkName: ${JSON.stringify(toChunkName(modulePath))} `,
          );
        };

        programPath.traverse({
          CallExpression(callPath) {
            const { callee } = callPath.node;

            if (t.isIdentifier(callee) && lazyNames.includes(callee.name)) {
              callPath.traverse({ Import: addChunkName });
            }
          },
        });
      },
    },
  },
});
