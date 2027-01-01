import {
  hasEmptyRegexAlternation,
  patternFromStringLiteralRaw,
} from "./regex-empty-alternation.js";

const EMPTY_ALT_MESSAGE =
  "Regex pattern contains an empty alternation (|) branch that matches any string. Remove the extra | or escape it as \\|.";

/** @type {import('eslint').Rule.RuleModule} */
const noEmptyRegexAlternation = {
  meta: {
    type: "problem",
    docs: {
      description:
        "disallow string-literal RegExp sources with empty alternation branches",
    },
    messages: {
      emptyAlt: EMPTY_ALT_MESSAGE,
    },
    schema: [],
  },
  create(context) {
    return {
      NewExpression(node) {
        if (
          node.callee.type !== "Identifier" ||
          node.callee.name !== "RegExp" ||
          node.arguments.length < 1
        ) {
          return;
        }
        const first = node.arguments[0];
        if (
          first.type !== "Literal" ||
          typeof first.value !== "string" ||
          typeof first.raw !== "string"
        ) {
          return;
        }
        const pattern = patternFromStringLiteralRaw(first.raw);
        if (pattern === undefined) {
          return;
        }
        if (hasEmptyRegexAlternation(pattern)) {
          context.report({ node: first, messageId: "emptyAlt" });
        }
      },
    };
  },
};

export const pountzasPlugin = {
  meta: {
    name: "@pountzas/eslint-config/internal-plugin",
  },
  rules: {
    "no-empty-regex-alternation": noEmptyRegexAlternation,
  },
};