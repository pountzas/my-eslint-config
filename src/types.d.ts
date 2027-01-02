/** Options shared by the React, Next.js, and Expo app factories. */
export interface AppConfigOptions {
  /** Absolute path of the folder that holds the app's `tsconfig.json` (usually `import.meta.dirname`). */
  tsconfigRootDir: string;
  /** Extra glob patterns to ignore, added to the preset's default ignores. */
  extraIgnores?: string[];
}

/** Options for {@link createNextAppConfig}. */
export interface NextAppConfigOptions extends AppConfigOptions {
  /** Absolute path of the Next.js app root, used for `settings.next.rootDir`. */
  nextRootDir: string;
}

/**
 * A boundaries selector: an element type name (`"feature"`), a list of them,
 * or an object selector such as `{ type: "feature" }` or
 * `{ element: { type: "cache", fileInternalPath: "Ctx.js" } }`.
 */
export type BoundariesSelector =
  | string
  | Record<string, unknown>
  | Array<string | Record<string, unknown>>;

/** An `element-types` policy: which elements `from` may (`allow`) or may not (`disallow`) depend on. */
export interface BoundariesElementTypesPolicy {
  from?: BoundariesSelector;
  allow?: BoundariesSelector;
  disallow?: BoundariesSelector;
  importKind?: string;
  message?: string;
}

/** An `entry-point` policy: which files inside the `target` element may be imported from outside. */
export interface BoundariesEntryPointPolicy {
  target: BoundariesSelector;
  allow?: string | string[];
  disallow?: string | string[];
  importKind?: string;
  message?: string;
}

/** An entry of `settings["boundaries/elements"]`. */
export type BoundariesElement =
  | string
  | {
      type: string;
      pattern: string | string[];
      mode?: "full" | "folder" | "file";
      capture?: string[];
      basePattern?: string;
      baseCapture?: string[];
      partialMatch?: boolean;
      stopMatching?: boolean;
      exclusive?: boolean;
    };

/** Options for {@link createBoundariesConfig}. */
export interface BoundariesConfigOptions {
  /**
   * Absolute path of the folder that holds the app's `tsconfig.json`. When set,
   * `settings["import/resolver"]` points the TypeScript resolver at that file.
   */
  tsconfigRootDir?: string;
  /** Glob patterns the boundaries rules run on. */
  files: string | string[];
  /** The app's element map (`settings["boundaries/elements"]`). */
  elements: BoundariesElement[];
  /** `boundaries/element-types` policies. */
  policies: BoundariesElementTypesPolicy[];
  /** `boundaries/entry-point` policies. */
  entryPoints: BoundariesEntryPointPolicy[];
}

