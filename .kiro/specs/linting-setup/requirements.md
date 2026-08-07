# Requirements Document

## Introduction

This feature establishes a comprehensive linting and code formatting configuration for the PokéCompanion application. The project is an Expo (React Native) + TypeScript app with a Vercel serverless API backend. Currently, the `package.json` defines a `"lint": "expo lint"` script but no ESLint configuration exists. This spec covers setting up ESLint with TypeScript-aware rules, React/React Native plugins, Prettier for formatting, and appropriate configurations for both the mobile app and the API layer.

## Glossary

- **Linter**: The ESLint static analysis tool that identifies problematic patterns in TypeScript and JavaScript code
- **Formatter**: The Prettier code formatting tool that enforces consistent code style
- **Flat_Config**: The ESLint flat configuration format (`eslint.config.js`) used in ESLint v9+
- **App_Code**: TypeScript/TSX source files in the `app/`, `components/`, `hooks/`, `lib/`, `stores/`, `contexts/`, and `types/` directories
- **API_Code**: TypeScript source files in the `api/` directory that run as Vercel serverless functions
- **Test_Code**: TypeScript test files in the `__tests__/` directory
- **CI_Pipeline**: The continuous integration system that runs automated checks on code changes

## Requirements

### Requirement 1: ESLint Configuration

**User Story:** As a developer, I want a properly configured ESLint setup, so that code quality issues are caught automatically during development.

#### Acceptance Criteria

1. THE Linter SHALL use the ESLint flat configuration format compatible with the Expo ecosystem
2. THE Linter SHALL extend the recommended TypeScript-ESLint rules with strict type-checking enabled
3. THE Linter SHALL include the React and React Hooks plugins with recommended rules for App_Code
4. THE Linter SHALL include import ordering and unused-import detection rules
5. WHEN the `npm run lint` command is executed, THE Linter SHALL analyze all App_Code, API_Code, and Test_Code files
6. THE Linter SHALL exclude the `node_modules/`, `dist/`, `.expo/`, and `assets/` directories from analysis

### Requirement 2: TypeScript Integration

**User Story:** As a developer, I want ESLint to leverage TypeScript's type information, so that type-aware lint rules can detect deeper issues.

#### Acceptance Criteria

1. THE Linter SHALL use the project's `tsconfig.json` for type-aware linting rules
2. THE Linter SHALL enforce the `no-explicit-any` rule as a warning to discourage untyped code
3. THE Linter SHALL enforce the `no-unused-vars` rule while ignoring variables prefixed with an underscore
4. THE Linter SHALL enforce consistent type import syntax using the `consistent-type-imports` rule

### Requirement 3: React Native and Expo Rules

**User Story:** As a developer, I want lint rules specific to React Native and Expo, so that platform-specific issues are caught early.

#### Acceptance Criteria

1. THE Linter SHALL enforce React Hooks dependency rules using the `react-hooks/exhaustive-deps` rule set to warning level
2. THE Linter SHALL enforce the `react/jsx-no-leaked-render` rule to prevent rendering issues with falsy values
3. THE Linter SHALL disable the `react/react-in-jsx-scope` rule since React 17+ automatic JSX transform is used
4. THE Linter SHALL apply React Native-specific rules only to files with `.tsx` extensions in App_Code directories

### Requirement 4: API Code Rules

**User Story:** As a developer, I want specific lint rules for the Vercel serverless API code, so that backend-specific patterns are properly validated.

#### Acceptance Criteria

1. THE Linter SHALL apply a separate rule override for API_Code files that disables React-specific rules
2. THE Linter SHALL enforce the `no-console` rule as a warning for API_Code to encourage structured logging
3. WHEN linting API_Code, THE Linter SHALL allow Node.js globals and module patterns

### Requirement 5: Prettier Integration

**User Story:** As a developer, I want Prettier integrated with ESLint, so that formatting is consistent and formatting conflicts with lint rules are eliminated.

#### Acceptance Criteria

1. THE Formatter SHALL be configured with a `.prettierrc` file at the project root
2. THE Formatter SHALL use the following settings: single quotes, trailing commas set to "all", 2-space indentation, 100-character print width, and semicolons enabled
3. THE Linter SHALL include the `eslint-config-prettier` integration to disable conflicting formatting rules
4. THE Formatter SHALL ignore the `node_modules/`, `dist/`, `.expo/`, and `assets/` directories via a `.prettierignore` file
5. WHEN a formatting violation is detected, THE Linter SHALL report it as a warning rather than an error

### Requirement 6: Test File Rules

**User Story:** As a developer, I want relaxed lint rules for test files, so that testing patterns like mocking and assertions are not flagged unnecessarily.

#### Acceptance Criteria

1. THE Linter SHALL apply a separate rule override for Test_Code files
2. WHILE linting Test_Code, THE Linter SHALL disable the `no-explicit-any` rule to allow flexible mocking
3. WHILE linting Test_Code, THE Linter SHALL allow the use of non-null assertions for test convenience
4. THE Linter SHALL recognize Vitest globals (`describe`, `it`, `expect`, `vi`) without requiring imports

### Requirement 7: Lint Scripts

**User Story:** As a developer, I want convenient npm scripts for linting and formatting, so that I can easily check and fix code quality issues.

#### Acceptance Criteria

1. THE package.json SHALL include a `lint` script that runs ESLint on the entire project
2. THE package.json SHALL include a `lint:fix` script that runs ESLint with the `--fix` flag to auto-correct fixable issues
3. THE package.json SHALL include a `format` script that runs Prettier with the `--write` flag on all supported files
4. THE package.json SHALL include a `format:check` script that runs Prettier with the `--check` flag for CI validation

### Requirement 8: Ignore Patterns

**User Story:** As a developer, I want generated and third-party files excluded from linting, so that only project source code is validated.

#### Acceptance Criteria

1. THE Linter SHALL ignore files matching these patterns: `node_modules/**`, `.expo/**`, `dist/**`, `assets/**`, `*.generated.ts`
2. THE Formatter SHALL ignore the same file patterns as the Linter plus lock files (`package-lock.json`)
3. IF a file matches an ignore pattern, THEN THE Linter SHALL skip the file without producing any output or error
