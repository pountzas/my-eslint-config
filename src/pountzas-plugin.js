import { hasEmptyRegexAlternation } from "./regex-empty-alternation.js";

/**
 * @param {import('eslint').Scope.Scope} scope
 * @param {import('eslint').ESTree.Identifier} identifier
 */
function isLocalBinding(scope, identifier) {
  let current = scope;
  while (current) {
    const variable = current.set.get(identifier.name);
    if (
      variable &&
      variable.defs.length > 0 &&
      variable.references.some((reference) => reference.identifier === identifier)
    ) {
      return true;
    }
    current = current.upper;
  }
  return false;
}

const EMPTY_ALT_MESSAGE =
  "Regex pattern contains an empty alternation (|) branch that matches any string. Remove the extra | or escape it as \\|.";

/**
 * @param {import('eslint').Rule.RuleContext} context
 * @param {import('eslint').AST.Token | import('eslint').AST.Node} literalNode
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
    /** @param {import('eslint').Rule.Node} node */
    function checkRegExpConstruction(node) {
      if (node.arguments.length < 1) {
        return;
      }
      if (node.callee.type !== "Identifier" || node.callee.name !== "RegExp") {
        return;
      }
      const scope = context.sourceCode.getScope(node);
      if (isLocalBinding(scope, node.callee)) {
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