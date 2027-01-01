import { hasEmptyRegexAlternation } from "./regex-empty-alternation.js";

const EMPTY_ALT_MESSAGE =
  "Regex pattern contains an empty alternation (|) branch that matches any string. Remove the extra | or escape it as \\|.";

/**
 * @param {import('eslint').Rule.RuleContext} context
 * @param {import('estree').Literal} literalNode
 */
function reportIfEmptyAlternation(context, literalNode) {
  if (
    literalNode.type !== "Literal" ||
    typeof literalNode.value !== "string"
  ) {
    return;
  }
  if (hasEmptyRegexAlternation(literalNode.value)) {
    context.report({ node: literalNode, messageId: "emptyAlt" });
  }
}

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
    /**
     * @param {import('estree').NewExpression | import('estree').CallExpression} node
     */
    function checkRegExpConstruction(node) {
      if (
        node.callee.type !== "Identifier" ||
        node.callee.name !== "RegExp" ||
        node.arguments.length < 1
      ) {
        return;
      }
      const first = node.arguments[0];
      if (first.type !== "Literal") {
        return;
      }
      reportIfEmptyAlternation(context, first);
    }

    return {
      "NewExpression, CallExpression": checkRegExpConstruction,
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