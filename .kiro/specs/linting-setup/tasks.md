# Implementation Plan: Linting Setup

## Overview

This plan implements a comprehensive ESLint + Prettier configuration for the PokéCompanion project. The setup uses ESLint's flat configuration format (`eslint.config.mjs`) with differentiated rule sets for app code (Expo/React Native), API code (Vercel serverless), and test code (Vitest). The existing `expo lint` script is replaced with a direct `eslint` invocation for full flat config control.

## Tasks

- [x] 1. Install linting and formatting dependencies
  - [x] 1.1 Install ESLint, typescript-eslint, and plugins as devDependencies
    - Run: `npm install -D eslint typescript-eslint eslint-plugin-react eslint-plugin-react-hooks eslint-plugin-import-x eslint-config-prettier prettier globals`
    - Verify all packages resolve without conflicts in `package.json`
    - _Requirements: 1.1, 1.2, 1.3, 1.4, 5.3_

- [x] 2. Create ESLint flat configuration
  - [x] 2.1 Create `eslint.config.mjs` with global ignores and base TypeScript config
    - Create the file at project root
    - Add global ignores for `node_modules/**`, `.expo/**`, `dist/**`, `assets/**`, `*.generated.ts`
    - Add base config extending `tseslint.configs.recommendedTypeChecked` for all `.ts/.tsx` files
    - Configure `projectService: true` and `tsconfigRootDir: import.meta.dirname`
    - Add `import-x` plugin with ordering and no-duplicates rules
    - Add `@typescript-eslint/no-explicit-any: warn`, `no-unused-vars` with underscore ignore pattern, and `consistent-type-imports: error`
    - _Requirements: 1.1, 1.2, 1.4, 1.6, 2.1, 2.2, 2.3, 2.4, 8.1_

  - [x] 2.2 Add App code config layer for React/React Native rules
    - Target files: `app/**/*.{ts,tsx}`, `components/**/*.{ts,tsx}`, `hooks/**/*.{ts,tsx}`, `lib/**/*.{ts,tsx}`, `stores/**/*.{ts,tsx}`, `contexts/**/*.{ts,tsx}`, `types/**/*.{ts,tsx}`
    - Add `eslint-plugin-react` and `eslint-plugin-react-hooks` plugins
    - Configure: `react-in-jsx-scope: off`, `jsx-no-leaked-render: warn`, `rules-of-hooks: error`, `exhaustive-deps: warn`
    - Set `react.version: detect` in settings
    - _Requirements: 3.1, 3.2, 3.3, 3.4_

  - [x] 2.3 Add API code config layer for Vercel serverless rules
    - Target files: `api/**/*.ts`
    - Add Node.js globals via `globals.node`
    - Configure `no-console: warn`
    - React-specific rules not applied (separate layer, not inherited)
    - _Requirements: 4.1, 4.2, 4.3_

  - [x] 2.4 Add Test code config layer with relaxed rules
    - Target files: `__tests__/**/*.{ts,tsx}`
    - Add Node.js globals and Vitest globals (`describe`, `it`, `expect`, `vi`, `beforeEach`, `afterEach`, `beforeAll`, `afterAll`)
    - Disable `@typescript-eslint/no-explicit-any` and `@typescript-eslint/no-non-null-assertion`
    - _Requirements: 6.1, 6.2, 6.3, 6.4_

  - [x] 2.5 Add eslint-config-prettier as the final config entry
    - Import and add `prettier` config as the last element in the config array
    - This disables all ESLint rules that conflict with Prettier formatting
    - _Requirements: 5.3, 5.5_

- [x] 3. Create Prettier configuration files
  - [x] 3.1 Create `.prettierrc` at project root
    - Configure: `semi: true`, `singleQuote: true`, `trailingComma: "all"`, `tabWidth: 2`, `printWidth: 100`
    - _Requirements: 5.1, 5.2_

  - [x] 3.2 Create `.prettierignore` at project root
    - Add ignore patterns: `node_modules/`, `.expo/`, `dist/`, `assets/`, `*.generated.ts`, `package-lock.json`
    - _Requirements: 5.4, 8.2_

- [x] 4. Update package.json scripts
  - [x] 4.1 Replace existing `lint` script and add `lint:fix`, `format`, and `format:check` scripts
    - Change `"lint": "expo lint"` to `"lint": "eslint ."`
    - Add `"lint:fix": "eslint . --fix"`
    - Add `"format": "prettier --write \"**/*.{ts,tsx,json,md}\""`
    - Add `"format:check": "prettier --check \"**/*.{ts,tsx,json,md}\""`
    - _Requirements: 7.1, 7.2, 7.3, 7.4_

- [x] 5. Checkpoint - Verify configuration loads correctly
  - Ensure the ESLint config loads without configuration errors (no exit code 2)
  - Run `npx eslint --print-config app/` to confirm config resolution
  - Fix any missing dependency or import errors in `eslint.config.mjs`
  - Ensure all tests pass, ask the user if questions arise.

- [x] 6. Run linter and fix configuration issues
  - [x] 6.1 Run `npm run lint` and resolve any config errors
    - Expect lint warnings/errors in source code (exit code 1 is acceptable)
    - Exit code 2 indicates a config problem that must be fixed
    - Fix any issues in `eslint.config.mjs` until the config loads cleanly
    - _Requirements: 1.5, 7.1_

  - [x] 6.2 Run `npm run format:check` and verify Prettier configuration works
    - Confirm Prettier reads `.prettierrc` correctly
    - Confirm `.prettierignore` patterns are respected
    - _Requirements: 5.1, 5.4, 7.4_

- [x] 7. Final checkpoint - Verify complete setup
  - Run `npm run lint`, `npm run lint:fix`, `npm run format`, and `npm run format:check` to confirm all scripts work
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- This feature does not have property-based tests since it produces static configuration files with no pure functions to test
- The `expo lint` script is intentionally replaced since Expo SDK 52 does not support flat config
- `eslint-plugin-import-x` is used instead of `eslint-plugin-import` for native flat config support
- `eslint-config-prettier` (rule disabling) is preferred over `eslint-plugin-prettier` (running Prettier inside ESLint) for better performance
- All tasks reference specific requirements for traceability
- Checkpoints ensure incremental validation of the configuration

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["2.1", "3.1", "3.2"] },
    { "id": 2, "tasks": ["2.2", "2.3", "2.4", "4.1"] },
    { "id": 3, "tasks": ["2.5"] },
    { "id": 4, "tasks": ["6.1", "6.2"] }
  ]
}
```
