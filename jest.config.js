// Jest config (was the `jest` block in package.json): a file, so the preset's
// transformIgnorePatterns can be extended rather than copied.
const { transformIgnorePatterns } = require('jest-expo/jest-preset');

// fontkit 3 and the dependencies it loads ship ESM only. Jest's CommonJS module
// registry can't run them, so babel-jest compiles them like the RN packages
// (font-contract.test.ts reads the shipped TTFs with fontkit).
const ESM_ONLY = ['fontkit', 'restructure', 'dfa', 'brotli', 'unicode-trie', 'unicode-properties'];

const PRESET_HEAD = '/node_modules/(?!(';
const [first, ...rest] = transformIgnorePatterns;
if (!first.startsWith(PRESET_HEAD)) {
  throw new Error(`jest-expo's first transformIgnorePattern changed shape: ${first}`);
}

module.exports = {
  preset: 'jest-expo',
  globalSetup: '<rootDir>/jest.global-setup.js',
  testEnvironment: 'node',
  testMatch: ['<rootDir>/src/**/*.test.ts'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  transformIgnorePatterns: [
    PRESET_HEAD + ESM_ONLY.map((name) => `${name}/`).join('|') + '|' + first.slice(PRESET_HEAD.length),
    ...rest,
  ],
};
