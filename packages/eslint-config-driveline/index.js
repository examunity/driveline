const { fixupPluginRules } = require('@eslint/compat');
const js = require('@eslint/js');
const babelParser = require('@babel/eslint-parser');
const typescriptPlugin = require('@typescript-eslint/eslint-plugin');
const importPlugin = require('eslint-plugin-import-x');
const jsxA11yPlugin = require('eslint-plugin-jsx-a11y');
const reactPlugin = require('eslint-plugin-react');
const reactHooksPlugin = require('eslint-plugin-react-hooks');
const globals = require('globals');

const unusedVarsOptions = { ignoreRestSiblings: true, caughtErrors: 'none' };

module.exports = [
  {
    name: 'driveline/base',
    files: ['**/*.{js,mjs,cjs,jsx,ts,tsx}'],
    plugins: {
      'import-x': importPlugin,
      // these plugins still use APIs that were removed in ESLint 10
      'jsx-a11y': fixupPluginRules(jsxA11yPlugin),
      react: fixupPluginRules(reactPlugin),
      'react-hooks': reactHooksPlugin,
    },
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.node,
        __DEV__: 'readonly',
      },
      parser: babelParser,
      parserOptions: {
        requireConfigFile: false,
        babelOptions: {
          // only the syntax matters for linting, so do not load the Babel config
          // of the project, which may target a different Babel version
          babelrc: false,
          configFile: false,
          parserOpts: {
            plugins: ['jsx', 'flow'],
          },
        },
        ecmaFeatures: {
          jsx: true,
        },
      },
    },
    rules: {
      ...js.configs.recommended.rules,
      ...importPlugin.flatConfigs.recommended.rules,
      ...jsxA11yPlugin.flatConfigs.recommended.rules,
      ...reactPlugin.configs.flat.recommended.rules,

      // eslint
      'array-callback-return': ['error', { allowImplicit: true }],
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      'no-eval': 'error',
      'no-template-curly-in-string': 'error',
      'no-unused-vars': ['error', unusedVarsOptions],
      'no-var': 'error',
      'prefer-const': 'error',

      // import
      'import-x/no-extraneous-dependencies': 'error',

      // jsx-a11y
      'jsx-a11y/anchor-is-valid': 'off',

      // react
      'react/prop-types': 'off', // deprecated
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
    },
    settings: {
      react: {
        version: 'detect',
      },
      'import-x/ignore': [
        'node_modules',
        '\\.(coffee|scss|css|less|hbs|svg|json)$',
      ],
      'import-x/resolver-next': [
        importPlugin.createNodeResolver({
          modules: ['node_modules', 'app'],
          extensions: ['.js', '.jsx', '.d.ts', '.ts', '.tsx'],
        }),
      ],
    },
  },
  ...typescriptPlugin.configs['flat/recommended'].map((config) => ({
    ...config,
    files: ['**/*.{ts,tsx}'],
  })),
  {
    name: 'driveline/typescript',
    files: ['**/*.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', unusedVarsOptions],

      // already checked by TypeScript
      'import-x/default': 'off',
      'import-x/named': 'off',
      'import-x/namespace': 'off',
      'import-x/no-named-as-default-member': 'off',
    },
  },
];
