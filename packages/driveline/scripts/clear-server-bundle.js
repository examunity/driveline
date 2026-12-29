const path = require('path');
const paths = require('../config/paths');

// Unload the server bundle of the dev build, so that the next request loads the new one.
module.exports = function clearServerBundle() {
  const outputPath = path.join(paths.appCache, 'dev', 'server') + path.sep;
  const isBundle = (filename) => filename.startsWith(outputPath);

  Object.keys(require.cache).forEach((key) => {
    const cachedModule = require.cache[key];

    if (isBundle(key)) {
      delete require.cache[key];
    } else if (cachedModule.children.some(({ id }) => isBundle(id))) {
      // The module that required the bundle also references it. Without this, no bundle that
      // was ever loaded could be garbage collected.
      cachedModule.children = cachedModule.children.filter(
        ({ id }) => !isBundle(id),
      );
    }
  });
};
