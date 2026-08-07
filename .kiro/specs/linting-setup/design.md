# Design Document: Linting Setup

## Overview

This design establishes a comprehensive ESLint + Prettier configuration for the PokéCompanion project using ESLint's flat configuration format (`eslint.config.mjs`). The setup provides TypeScript-aware linting with differentiated rule sets for the three code zones: app code (Expo/React Native), API code (Vercel serverless), and test code (Vitest).

Since Expo SDK 52 does not natively support flat config via `expo lint`, the design replaces the `expo lint` script with a direct `eslint` invocation, giving full control over the configuration while maintaining compatibility with the Expo ecosystem.

### Key Design Decisions

1. **Flat config over legacy**: The ESLint flat config (`eslint.config.mjs`) is the current standard (ESLint v9+) and provides simpler, more explicit configuration without extends chains or implicit merging.
2. **Direct ESLint over `expo lint`**: SDK 52's `expo lint` only supports legacy config. Using `eslint` directly gives full flat config control.
3. **`eslint-config-prettier` over `eslint-plugin-prettier`**: The config-only approach (disabling conflicting rules) is lighter-weight and avoids running Prettier within ESLint's execution loop, which is slower.
4. **typescript-eslint v8**: Provides native flat config support via `tseslint.config()` helper with full type-aware linting.
5. **eslint-plugin-react (not eslint-plugin-react-native)**: The `eslint-plugin-react-native` package has incomplete flat config support. React hooks and JSX rules from `eslint-plugin-react` and `eslint-plugin-react-hooks` cover the most important React Native lint needs.

## Architecture

```mermaid
graph TD
    A[eslint.config.mjs] --> B[Base Config<br/>All TS files]
    A --> C[App Config<br/>app/, components/, hooks/,<br/>lib/, stores/, contexts/, types/]
    A --> D[API Config<br/>api/]
    A --> E[Test Config<br/>__tests__/]

    B --> F[typescript-eslint/recommended-type-checked]
    B --> G[eslint-plugin-import-x]

    C --> H[eslint-plugin-react]
    C --> I[eslint-plugin-react-hooks]

    D --> J[Node.js globals]
    D --> K[no-console: warn]

    E --> L[Relaxed type rules]
    E --> M[Vitest globals]

    A --> N[eslint-config-prettier<br/>LAST - disables formatting rules]
```

The configuration is structured as layered config objects in an array. Each layer targets specific file patterns and builds on the base TypeScript rules. `eslint-config-prettier` is always the final entry to override any formatting-related rules from other configs.

## Components and Interfaces

### Configuration Files

| File                | Purpose                                    |
| ------------------- | ------------------------------------------ |
| `eslint.config.mjs` | Main ESLint flat config with all rule sets |
| `.prettierrc`       | Prettier formatting options                |
| `.prettierignore`   | Files excluded from Prettier               |

### Package Dependencies (devDependencies)

| Package                     | Version   | Purpose                                                               |
| --------------------------- | --------- | --------------------------------------------------------------------- |
| `eslint`                    | `^9.0.0`  | Core linter engine                                                    |
| `typescript-eslint`         | `^8.0.0`  | TypeScript parser + recommended rules                                 |
| `eslint-plugin-react`       | `^7.37.0` | React JSX rules                                                       |
| `eslint-plugin-react-hooks` | `^5.0.0`  | React Hooks rules (flat config compatible)                            |
| `eslint-plugin-import-x`    | `^4.0.0`  | Import ordering/validation (flat config fork of eslint-plugin-import) |
| `eslint-config-prettier`    | `^10.0.0` | Disables ESLint rules that conflict with Prettier                     |
| `prettier`                  | `^3.4.0`  | Code formatter                                                        |
| `globals`                   | `^15.0.0` | Global variable definitions for ESLint flat config                    |

**Note**: `eslint-plugin-import-x` is used instead of `eslint-plugin-import` because it has native flat config support and is actively maintained as the flat-config-first successor.

### eslint.config.mjs Structure

```javascript
// @ts-check
import tseslint from 'typescript-eslint';
import reactPlugin from 'eslint-plugin-react';
import reactHooksPlugin from 'eslint-plugin-react-hooks';
import importXPlugin from 'eslint-plugin-import-x';
import prettier from 'eslint-config-prettier';
import globals from 'globals';

export default tseslint.config(
  // Global ignores
  { ignores: ['node_modules/**', '.expo/**', 'dist/**', 'assets/**', '*.generated.ts'] },

  // Base TypeScript config - all .ts/.tsx files
  {
    files: ['**/*.{ts,tsx}'],
    extends: [...tseslint.configs.recommendedTypeChecked],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    plugins: { 'import-x': importXPlugin },
    rules: {
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/no-unused-vars': [
        'warn',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/consistent-type-imports': ['error', { prefer: 'type-imports' }],
      'import-x/order': [
        'warn',
        {
          groups: ['builtin', 'external', 'internal', 'parent', 'sibling', 'index'],
          'newlines-between': 'always',
          alphabetize: { order: 'asc' },
        },
      ],
      'import-x/no-duplicates': 'warn',
    },
  },

  // App code - React/React Native rules
  {
    files: [
      'app/**/*.{ts,tsx}',
      'components/**/*.{ts,tsx}',
      'hooks/**/*.{ts,tsx}',
      'lib/**/*.{ts,tsx}',
      'stores/**/*.{ts,tsx}',
      'contexts/**/*.{ts,tsx}',
      'types/**/*.{ts,tsx}',
    ],
    plugins: { react: reactPlugin, 'react-hooks': reactHooksPlugin },
    settings: { react: { version: 'detect' } },
    rules: {
      'react/react-in-jsx-scope': 'off',
      'react/jsx-no-leaked-render': 'warn',
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
    },
  },

  // API code - Vercel serverless
  {
    files: ['api/**/*.ts'],
    languageOptions: { globals: { ...globals.node } },
    rules: {
      'no-console': 'warn',
    },
  },

  // Test code - relaxed rules
  {
    files: ['__tests__/**/*.{ts,tsx}'],
    languageOptions: {
      globals: {
        ...globals.node,
        describe: 'readonly',
        it: 'readonly',
        expect: 'readonly',
        vi: 'readonly',
        beforeEach: 'readonly',
        afterEach: 'readonly',
        beforeAll: 'readonly',
        afterAll: 'readonly',
      },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-non-null-assertion': 'off',
    },
  },

  // Prettier must be last - disables all formatting rules
  prettier,
);
```

### .prettierrc

```json
{
  "semi": true,
  "singleQuote": true,
  "trailingComma": "all",
  "tabWidth": 2,
  "printWidth": 100
}
```

### .prettierignore

```
node_modules/
.expo/
dist/
assets/
*.generated.ts
package-lock.json
```

### package.json Scripts

```json
{
  "lint": "eslint .",
  "lint:fix": "eslint . --fix",
  "format": "prettier --write \"**/*.{ts,tsx,json,md}\"",
  "format:check": "prettier --check \"**/*.{ts,tsx,json,md}\""
}
```

## Data Models

This feature does not introduce runtime data models. The configuration is entirely static — ESLint and Prettier read their respective config files at invocation time.

### Configuration Dependency Graph

```mermaid
graph LR
    A[package.json scripts] --> B[eslint CLI]
    B --> C[eslint.config.mjs]
    C --> D[tsconfig.json<br/>type-aware parsing]

    A --> E[prettier CLI]
    E --> F[.prettierrc]
    E --> G[.prettierignore]

    C --> H[eslint-config-prettier<br/>rule disabling]
```

## Error Handling

| Scenario                                  | Behavior                                                                                                        |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Missing `tsconfig.json`                   | typescript-eslint `projectService` auto-discovers the nearest tsconfig; fails with clear error if none found    |
| File matches ignore pattern               | ESLint silently skips the file, no output                                                                       |
| Prettier config parse error               | Prettier exits with descriptive JSON parse error                                                                |
| Unknown rule in config                    | ESLint exits with "rule not found" error pointing to the config line                                            |
| Type-checking errors in non-project files | `projectService: true` handles this gracefully by only type-checking files within the tsconfig project boundary |

## Testing Strategy

**Property-based testing is NOT applicable** for this feature. This is a configuration/setup feature that produces static configuration files. There are no pure functions with varying inputs, no transformations to round-trip, and no universal properties to verify across input spaces. The behavior is deterministic and validated by:

### Approach: Smoke Tests + Example-Based Validation

1. **Installation verification**: Run `npm install` and verify all dev dependencies resolve without conflicts
2. **Lint execution smoke test**: Run `eslint .` and confirm it exits without configuration errors (exit code 0 or 1 for lint issues, not 2 for config errors)
3. **Prettier execution smoke test**: Run `prettier --check .` and confirm it exits without configuration errors
4. **Ignore pattern verification**: Create a test file in `dist/` or `assets/` and confirm it is not linted
5. **Rule activation examples**:
   - Confirm `no-explicit-any` triggers a warning on app code but not test code
   - Confirm `no-console` triggers a warning on API code but not app code
   - Confirm `react-in-jsx-scope` does NOT trigger on `.tsx` files
   - Confirm `consistent-type-imports` enforces `import type` syntax
6. **Script verification**: Run each package.json script (`lint`, `lint:fix`, `format`, `format:check`) and confirm expected behavior

### Manual Validation Checklist

- [ ] VS Code ESLint extension loads the flat config correctly
- [ ] VS Code Prettier extension formats on save using `.prettierrc` settings
- [ ] No rule conflicts between ESLint and Prettier (eslint-config-prettier handles this)
- [ ] TypeScript path aliases (`@/*`, `@lib/*`, `@middleware/*`) resolve correctly in lint
