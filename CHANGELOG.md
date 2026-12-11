## [1.2.0](https://github.com/pountzas/my-eslint-config/compare/v1.1.1...v1.2.0) (2026-12-11)

### Features

* ship TypeScript declarations and fail early when the Expo preset runs on ESLint 10 ([9adb674](https://github.com/pountzas/my-eslint-config/commit/9adb67494972b9f38342b6fe37cf6cbeac134846))

### Bug Fixes

* detect the running ESLint for the Expo ESLint 10 guard ([219d5d6](https://github.com/pountzas/my-eslint-config/commit/219d5d6c7398cf05376fea844fe20c5dbb656457))

## [1.1.1](https://github.com/pountzas/my-eslint-config/compare/v1.1.0...v1.1.1) (2026-12-11)

### Bug Fixes

* set an explicit React version in the Expo preset so it works on ESLint 10 ([3890240](https://github.com/pountzas/my-eslint-config/commit/38902407ab364e97f6b4e635183d970bf5f96995))

## [1.1.0](https://github.com/pountzas/my-eslint-config/compare/v1.0.2...v1.1.0) (2026-12-07)

### Features

* add fixture cases for vacuous literal-true assertions ([ee324d4](https://github.com/pountzas/my-eslint-config/commit/ee324d48b6a44c8a3f1f9001d56d764a4bc393f7))
* address review feedback on vacuous assertion selectors ([e93660b](https://github.com/pountzas/my-eslint-config/commit/e93660b1f80679a7dd432c8327cdcfdfbd0c1c3f))
* align vacuous-assert fixture message assertion with rule text ([fcf9668](https://github.com/pountzas/my-eslint-config/commit/fcf9668a0b8570323422e40231cd2676b7150e66))
* ban vacuous assert.ok(true) and expect(true) via no-restricted-syntax ([6c602a8](https://github.com/pountzas/my-eslint-config/commit/6c602a822d2e22423a0118588e91767dcb6dd85f))
* normalize path suffix checks in boundaries advisory test ([2291fcc](https://github.com/pountzas/my-eslint-config/commit/2291fcc0202042d2abd3afeebe8fdc7c046032fa))

## [1.0.2](https://github.com/pountzas/my-eslint-config/compare/v1.0.1...v1.0.2) (2026-12-05)

### Bug Fixes

* **boundaries:** run boundaries on the dependencies rule to drop v7 deprecation warnings ([71cf0fc](https://github.com/pountzas/my-eslint-config/commit/71cf0fc0b0fef01fab577c0274994b6658a8a043))

## [1.0.1](https://github.com/pountzas/my-eslint-config/compare/v1.0.0...v1.0.1) (2026-12-05)

### Bug Fixes

* **deps:** bump eslint-plugin-boundaries to 7.4.5 to drop vulnerable handlebars ([233afff](https://github.com/pountzas/my-eslint-config/commit/233afff2c6d8e83f2130a008b02345a1c6fd6928))

## 1.0.0 (2026-12-04)

### Features

* publish @pountzas/eslint-config with semantic-release ([18da630](https://github.com/pountzas/my-eslint-config/commit/18da630e05e9de762d8602671945fa003aef1239))

### Bug Fixes

* accept boundaries rules and conventional commit titles ([bd0f496](https://github.com/pountzas/my-eslint-config/commit/bd0f496b1319b06a6993f0401aca65e28401d196))
* **ci:** configure setup-node npm registry for [@pountzas](https://github.com/pountzas) scope ([94a6c8c](https://github.com/pountzas/my-eslint-config/commit/94a6c8c3a1a442faf8cc2a2c7ee3632160cdcf03))
* disable npm provenance for NPM_TOKEN publish retry ([c510117](https://github.com/pountzas/my-eslint-config/commit/c510117712bb217a2a4eb70bcd15815651e8df1e))
* strip expo react-hooks plugin before flat hooks v7 ([5b98aa7](https://github.com/pountzas/my-eslint-config/commit/5b98aa7b85773197814386c56d53df84bb42f7ff))
