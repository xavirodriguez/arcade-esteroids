const v = (p) => `<rootDir>/vendor/tiny-aster/${p}/src`;
module.exports = {
  testEnvironment: 'node',
  testMatch: ['<rootDir>/src/games/**/__tests__/**/*.test.ts'],
  transform: {
    '^.+\\.tsx?$': ['ts-jest', {
      diagnostics: false,
      tsconfig: { module: 'commonjs', strict: true, strictPropertyInitialization: false, esModuleInterop: true },
    }],
  },
  moduleNameMapper: {
    '^@tiny-aster/core$': `${v('core')}/index.ts`,
    '^@tiny-aster/core/internal$': `${v('core')}/internal.ts`,
    '^@tiny-aster/gameplay-kit$': `${v('gameplay-kit')}/index.ts`,
  },
};
