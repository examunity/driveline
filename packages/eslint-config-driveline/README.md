# eslint-config-driveline

This package includes the ESLint configuration used by [Driveline](https://github.com/examunity/driveline).

## Usage

Requires ESLint 10 and Node.js 22.18 or newer (or 24.11 or newer).

```
npm install --save-dev eslint eslint-config-driveline
```

```js
// eslint.config.js
const driveline = require('eslint-config-driveline');

module.exports = [
  { ignores: ['.driveline/**', 'public/dist/**'] },
  ...driveline,
  {
    files: ['**/*.{js,jsx,ts,tsx}'],
    rules: {
      // your overrides
    },
  },
];
```

## Migrating from 1.x

- `.eslintrc.js` is no longer supported. Replace it with an `eslint.config.js` as shown above, and move the entries of `.eslintignore` to `ignores`.
- `eslint-config-airbnb` is replaced by the recommended rules of ESLint, typescript-eslint and the React, JSX accessibility and import plugins, so far fewer rules are enabled. Disable comments for rules that are no longer enabled are reported as warnings; `eslint --fix` removes them.
- `eslint-plugin-import` is replaced by [`eslint-plugin-import-x`](https://github.com/un-ts/eslint-plugin-import-x). Rename the `import/` prefix of rules in your overrides and disable comments to `import-x/`.
- `react-hooks/rules-of-hooks` and `react-hooks/exhaustive-deps` are now enabled.
- The Babel config of your project is no longer loaded for linting. JSX and Flow are supported by default.
