const webpack = require('webpack');
const path = require('path');
const fs = require('fs');
const webpackConfigClient = require('../config/webpack-prod-client');
const webpackConfigServer = require('../config/webpack-prod-server');
const paths = require('../config/paths');

module.exports = function build(config) {
  const cacheDir = path.join(paths.appCache, 'prod');
  const clientCacheDir = path.join(paths.appCache, 'prod', 'client');
  const serverCacheDir = path.join(paths.appCache, 'prod', 'server');

  // Clear cache directory
  if (!config.only) {
    fs.rmSync(cacheDir, { recursive: true, force: true });
  }
  if (config.only === 'CLIENT') {
    fs.rmSync(clientCacheDir, { recursive: true, force: true });
  }
  if (config.only === 'SERVER') {
    fs.rmSync(serverCacheDir, { recursive: true, force: true });
  }

  const webpackConfigs = [];

  if (!config.only || config.only === 'CLIENT') {
    webpackConfigs.push(webpackConfigClient());
  }
  if (!config.only || config.only === 'SERVER') {
    webpackConfigs.push(webpackConfigServer());
  }

  // webpack compiler
  const compiler = webpack(webpackConfigs);

  compiler.run((err, stats) => {
    if (err) {
      console.error(err);
      process.exitCode = 1;
      return;
    }

    // Exit with an error code on compile errors, so that e.g. CI builds fail.
    if (stats.hasErrors()) {
      process.exitCode = 1;
    }

    // save client stats to file
    if (!config.only || config.only === 'CLIENT') {
      const json = stats.toJson().children[0];

      fs.writeFile(
        path.join(clientCacheDir, 'webpack-stats.json'),
        JSON.stringify(json),
        (fileErr) => {
          if (fileErr) console.log(fileErr);
        },
      );
    }

    // console log stats
    console.log(
      stats.toString({
        colors: true,
      }),
    );

    compiler.close((closeErr) => {
      if (closeErr) console.error(closeErr);
    });
  });
};
