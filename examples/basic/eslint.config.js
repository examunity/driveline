const driveline = require('eslint-config-driveline');

module.exports = [
  { ignores: ['.driveline/**', 'public/dist/**'] },
  ...driveline,
];
