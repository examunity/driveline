const driveline = require('eslint-config-driveline');

module.exports = [
  {
    ignores: [
      '.driveline/**',
      '.expo/**',
      'dist/**',
      'public/dist/**',
      'web-build/**',
    ],
  },
  ...driveline,
];
