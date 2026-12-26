const packsy = require('packsy/config-eslint');

module.exports = [
  ...packsy,
  {
    files: ['**/eslint.config.js'],
    rules: {
      'import-x/no-extraneous-dependencies': [
        'error',
        { devDependencies: true },
      ],
    },
  },
];
