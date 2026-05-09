import type { Config } from 'jest'

const config: Config = {
  moduleFileExtensions: ['js', 'json', 'ts'],
  rootDir: '.',
  testRegex: '.*\\.spec\\.ts$',
  transform: {
    '^.+\\.ts$': ['ts-jest', { tsconfig: 'tsconfig.test.json' }],
  },
  collectCoverageFrom: [
    'apps/**/*.ts',
    '!apps/**/*.spec.ts',
    '!apps/**/*.module.ts',
    '!apps/**/main.ts',
    '!apps/**/types.ts',
  ],
  testEnvironment: 'node',
}

export default config
