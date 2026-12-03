# my-eslint-config

Shared ESLint flat configs for pountzas apps. This package is **@pountzas/eslint-config**.

## Install

Add the preset as a dependency (tag `v1.0.0`):

```json
"@pountzas/eslint-config": "github:pountzas/my-eslint-config#v1.0.0"
```

Import a factory from the package in your `eslint.config.js` and pass repo-specific paths, ignores, and boundary maps.

Rust Clippy, rustfmt, and cargo-deny copy-in templates are documented in [rust/README.md](./rust/README.md).

## React Compiler

The **React Compiler build plugin** is out of scope for this package. The ESLint rules from `eslint-plugin-react-hooks` v7—including those in `reactHooks.configs.flat.recommended`—work **without** installing or enabling the Compiler in your bundler. See [eslint-plugin-react-hooks](https://react.dev/reference/eslint-plugin-react-hooks).

Official preset source: [`reactHooks.configs.flat.recommended`](https://github.com/facebook/react/blob/main/packages/eslint-plugin-react-hooks/README.md) (not `recommended-latest`, not `reactHooks.configs.recommended.rules`). Background: [React Compiler 1.0](https://react.dev/blog/2025/10/07/react-compiler-1).

## Typed TypeScript

All app factories use [`tseslint.configs.strictTypeChecked`](https://typescript-eslint.io/users/configs/) with `languageOptions.parserOptions.projectService: true`. See [typed linting](https://typescript-eslint.io/getting-started/typed-linting/).

## Factories

Each factory returns an ESLint flat config array. Rules listed below are set to **`error`** in the factories (even when a recommended preset leaves them `warn` or off).

### `createReactAppConfig({ tsconfigRootDir, extraIgnores })`

For Vite and Tauri web UIs. Builds on:

- `js.configs.recommended`
- `tseslint.configs.strictTypeChecked`
- `tseslint.configs.stylisticTypeChecked`
- `react.configs.flat["jsx-runtime"]`
- `reactHooks.configs.flat.recommended`
- `reactRefresh.configs.vite`
- `jsxA11y.flatConfigs.strict`

Test files matching `**/*.{test,spec}.{ts,tsx}` and `__tests__` trees also spread [`testingLibrary.configs['flat/react']`](https://github.com/testing-library/eslint-plugin-testing-library/blob/main/README.md).

**Error-level rules (among others):** `react-hooks/exhaustive-deps`, `react-hooks/set-state-in-effect`, `react-hooks/set-state-in-render`, `react-hooks/refs`, `react-hooks/static-components`, `@typescript-eslint/no-explicit-any`, `@typescript-eslint/no-non-null-assertion`, `@typescript-eslint/switch-exhaustiveness-check`, `@typescript-eslint/consistent-type-imports`, and `@typescript-eslint/no-restricted-types` (bans `React.FC` and `React.FunctionComponent`—use a plain function and a props type instead).

### `createNextAppConfig({ tsconfigRootDir, nextRootDir })`

For Next.js. Same TypeScript and React hooks stack as the React app factory, plus [`@next/eslint-plugin-next`](https://nextjs.org/docs/app/api-reference/config/eslint) `configs['core-web-vitals']` when `react-hooks` is already configured. **Do not** spread `eslint-config-next`; that meta-config also pulls `react-hooks` and can collide with this preset.

Uses the same test-file `testingLibrary.configs['flat/react']` spread and the same **error-level** rule set as `createReactAppConfig`.

### `createExpoAppConfig({ tsconfigRootDir })`

For Expo. Starts from `eslint-config-expo/flat`, then applies the same TypeScript strict typed configs and `reactHooks.configs.flat.recommended` so hooks v7 wins over whatever Expo bundles.

Same test-file Testing Library config and the same **error-level** rules as the React app factory.

### `createBoundariesConfig({ files, elements, policies, entryPoints })`

Helper that wires [`eslint-plugin-boundaries`](https://github.com/javierbrea/eslint-plugin-boundaries) ([npm](https://www.npmjs.com/package/eslint-plugin-boundaries)). Each app passes its own folder map (`elements`, `policies`, `entryPoints`); the preset does not ship one global map.

## References

| Topic | Source |
| --- | --- |
| React hooks flat recommended | [eslint-plugin-react-hooks README](https://github.com/facebook/react/blob/main/packages/eslint-plugin-react-hooks/README.md), [React Compiler 1.0](https://react.dev/blog/2025/10/07/react-compiler-1) |
| Hooks lint without Compiler | [eslint-plugin-react-hooks reference](https://react.dev/reference/eslint-plugin-react-hooks) |
| TypeScript ESLint strict typed | [Shared configs](https://typescript-eslint.io/users/configs/), [Typed linting](https://typescript-eslint.io/getting-started/typed-linting/) |
| Next.js ESLint | [ESLint config (App Router)](https://nextjs.org/docs/app/api-reference/config/eslint) |
| Testing Library (tests only) | [eslint-plugin-testing-library](https://github.com/testing-library/eslint-plugin-testing-library/blob/main/README.md) |
| Module boundaries | [eslint-plugin-boundaries](https://github.com/javierbrea/eslint-plugin-boundaries), [npm package](https://www.npmjs.com/package/eslint-plugin-boundaries) |