# my-eslint-config

Shared ESLint flat configs for pountzas apps. This package is **@pountzas/eslint-config**.

Rust Clippy, rustfmt, and cargo-deny copy-in templates are documented in [rust/README.md](./rust/README.md).

## Releases

Versions are published to [npm](https://www.npmjs.com/package/@pountzas/eslint-config) by [semantic-release](https://semantic-release.gitbook.io/) when Conventional Commits land on `main`.

| Commit / PR title prefix | Version bump |
| --- | --- |
| `feat:` | minor (first `feat:` on `main` publishes **1.0.0** from `0.0.0-development`) |
| `fix:`, `perf:` | patch |
| `feat!:`, `fix!:`, or `BREAKING CHANGE:` footer | major |
| `chore:`, `docs:`, `ci:`, `test:` | no publish |

Prefer **squash merge** so the PR title becomes the release commit, matching [pountzas/SVG-flags](https://github.com/pountzas/SVG-flags). **Exception:** ESLint rule PRs use `--merge` so every `feat:` commit on `main` counts for semantic-release (see [Adding a rule](#adding-a-rule)). Releases use npm **trusted publishing** (OIDC); the workflow does not store an `NPM_TOKEN`.

## Install

```json
"@pountzas/eslint-config": "^1.0.0"
```

Import a factory from the package in your `eslint.config.js` and pass repo-specific paths, ignores, and boundary maps.

### TypeScript declarations

The package ships its own `.d.ts` files for every entry point (`.`, `./react-app`, `./next-app`, `./expo-app`, `./boundaries`), wired through `types` and the `exports` `"types"` conditions in `package.json`. A typed `eslint.config.ts` (or an `eslint.config.mjs` checked with `// @ts-check`) gets the factory option types (`tsconfigRootDir`, `nextRootDir`, `extraIgnores`, and the boundaries maps) and a `Linter.Config[]` return type with no local shim. The declarations import `Linter` from `eslint`, which is already a peer dependency.

### ESLint versions

The peer range is `eslint ^9.22.0 || ^10`, but support differs by preset:

| Preset | ESLint 9 | ESLint 10 |
| --- | --- | --- |
| `createReactAppConfig` | yes | yes |
| `createNextAppConfig` | yes | yes |
| `createExpoAppConfig` | yes | **no**: use ESLint 9 |
| `createBoundariesConfig` | yes | yes |

`eslint-config-expo` pulls in `eslint-plugin-react`, which calls the `context.getFilename()` API that ESLint 10 removed, so linting an Expo app with ESLint 10 crashes with `contextOrFilename.getFilename is not a function`. `createExpoAppConfig` checks the installed ESLint version when it is called and throws a clear error on ESLint 10 or newer instead of letting that crash happen mid-lint. npm peer ranges apply to the whole package and cannot be set per preset, so the range keeps `^10` for the React and Next.js presets. Expo apps should install `eslint@^9.22.0` (for example in a workspace such as an Expo companion app inside a repo whose root uses ESLint 10).

## React Compiler

The **React Compiler build plugin** is out of scope for this package. The ESLint rules from `eslint-plugin-react-hooks` v7—including those in `reactHooks.configs.flat.recommended`—work **without** installing or enabling the Compiler in your bundler. See [eslint-plugin-react-hooks](https://react.dev/reference/eslint-plugin-react-hooks).

Official preset source: [`reactHooks.configs.flat.recommended`](https://github.com/facebook/react/blob/main/packages/eslint-plugin-react-hooks/README.md) (not `recommended-latest`, not `reactHooks.configs.recommended.rules`). Background: [React Compiler 1.0](https://react.dev/blog/2025/10/07/react-compiler-1).

If `React.FC` is not caught by `@typescript-eslint/no-restricted-types` alone, this preset also enables a `no-restricted-syntax` selector for namespaced `React.FC` / `FunctionComponent` types. The same rule also bans vacuous `assert.ok(true)` and `expect(true)` in tests—assert the value or output the test is meant to guard instead.

## Typed TypeScript

All app factories use [`tseslint.configs.strictTypeChecked`](https://typescript-eslint.io/users/configs/) with `languageOptions.parserOptions.projectService: true`. See [typed linting](https://typescript-eslint.io/getting-started/typed-linting/).

## Factories

The React, Next, and Expo factories return an ESLint flat config array. createBoundariesConfig() returns one object and must not be spread. Rules listed below are set to **`error`** in the factories (even when a recommended preset leaves them `warn` or off).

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

Helper that wires [`eslint-plugin-boundaries`](https://github.com/javierbrea/eslint-plugin-boundaries) ([npm](https://www.npmjs.com/package/eslint-plugin-boundaries)). It returns one config object; put that object in the flat config array instead of spreading it. Each app passes its own folder map (`elements`, `policies`, `entryPoints`); the preset does not ship one global map. Internally both rule blocks run on the non-deprecated `boundaries/dependencies` rule (the rule IDs stay `boundaries/element-types` and `boundaries/entry-point`, so existing `eslint-disable` comments keep working), so linting prints no eslint-plugin-boundaries v7 deprecation warnings.

## Adding a rule

When the same agent mistake shows up often enough to encode in this package, add enforcement here using the steps below. Each error message must tell the author what to do instead (same style as the `React.FC` bans in `src/shared-rules.js`, where `@typescript-eslint/no-restricted-types` and `no-restricted-syntax` both say to use a plain function and a props type).

1. **Prefer an existing plugin rule** already in the stack. Turn it on at **`error`** in `SHARED_TYPED_RULES` or `MANDATORY_ERROR_RULES` in `src/shared-rules.js` when it should apply to every app factory. Do that only when every factory that should enforce the rule already registers the plugin. `react-refresh` is registered in `src/react-app.js` and not in the Next or Expo factories, so a `react-refresh/*` rule has to be registered on each factory that uses it.
2. **If no plugin rule fits**, add a `no-restricted-imports` or `no-restricted-syntax` entry with an instruction-style `message` (again, follow the `React.FC` entries in `shared-rules.js`).
3. **If neither restriction can express the pattern**, add a small custom rule in this package and register it only on the factories that should enforce it.

**Fixtures:** every new rule ships with a **bad** fixture that must fail on that `ruleId` and a **good** fixture that must pass. Add the files under `fixtures/` and one row in `FIXTURE_LINT_CASES` in `test/fixture-lint-runner.js`. `test/fixtures.test.js` runs that table. Do not add a one-off fixture test in `test/factories.test.js`.

**Publishing rule work:** use `feat:` on every commit that should publish a **minor** from `main`. Commits prefixed with `docs:`, `test:`, `chore:`, or `ci:` do **not** publish (see the Releases table above). Merge rule PRs with **`--merge`**, not squash—semantic-release reads **every** commit on `main`, not only the PR title.

**Outside this package:** patterns no ESLint rule can catch belong in the affected app’s `AGENTS.md`, not here. Gaps in skills or workflow are tracked separately and updated in the matching skill; that is not part of a rule PR. After a rule is on `main` and published, the triage note for that pattern is marked done and linked to the rule PR—Issue Writer handles that follow-up, not this repo.

## References

| Topic | Source |
| --- | --- |
| React hooks flat recommended | [eslint-plugin-react-hooks README](https://github.com/facebook/react/blob/main/packages/eslint-plugin-react-hooks/README.md), [React Compiler 1.0](https://react.dev/blog/2025/10/07/react-compiler-1) |
| Hooks lint without Compiler | [eslint-plugin-react-hooks reference](https://react.dev/reference/eslint-plugin-react-hooks) |
| TypeScript ESLint strict typed | [Shared configs](https://typescript-eslint.io/users/configs/), [Typed linting](https://typescript-eslint.io/getting-started/typed-linting/) |
| Next.js ESLint | [ESLint config (App Router)](https://nextjs.org/docs/app/api-reference/config/eslint) |
| Testing Library (tests only) | [eslint-plugin-testing-library](https://github.com/testing-library/eslint-plugin-testing-library/blob/main/README.md) |
| Module boundaries | [eslint-plugin-boundaries](https://github.com/javierbrea/eslint-plugin-boundaries), [npm package](https://www.npmjs.com/package/eslint-plugin-boundaries) |