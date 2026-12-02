/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

/**
 * Warns on `state = nextState;` inside an inline Redux Toolkit case reducer that never returns a value.
 * Reassigning the draft parameter only rebinds a local variable, so immer never sees the new state.
 * Detection is deliberately narrow: only the second argument of `.addCase()` / `.addMatcher()` is inspected,
 * and nested functions are ignored. Only writes to the parameter binding itself count; a block-local variable
 * that shadows the parameter is left alone.
 *
 * `addCase` on the result of a call to a known return-discarding wrapper (`interactions(builder).addCase(...)`)
 * is reported with its own message, and a returned value does not count as a fix there. Any other builder factory
 * keeps normal return handling.
 */

const CASE_REDUCER_REGISTRARS = new Set(['addCase', 'addMatcher']);

function isCaseReducerFunction(node) {
  const call = node.parent;
  return (
    call &&
    call.type === 'CallExpression' &&
    call.arguments[1] === node &&
    call.callee.type === 'MemberExpression' &&
    !call.callee.computed &&
    call.callee.property.type === 'Identifier' &&
    CASE_REDUCER_REGISTRARS.has(call.callee.property.name)
  );
}

// `undefined` and `void 0` return no replacement state, exactly like a bare `return;`
function isValueReturn(argument) {
  if (!argument) return false;
  if (argument.type === 'Identifier' && argument.name === 'undefined') return false;
  if (argument.type === 'UnaryExpression' && argument.operator === 'void') return false;
  return true;
}

// Wrappers known to discard what a case returns. Other builder factories keep normal return handling, because
// a plain call receiver says nothing about the callback's return value.
const RETURN_DISCARDING_WRAPPERS = new Set(['interactions']);

function isReturnDiscardingWrapperCall(node) {
  const { object } = node.parent.callee;
  return (
    object.type === 'CallExpression' &&
    object.callee.type === 'Identifier' &&
    RETURN_DISCARDING_WRAPPERS.has(object.callee.name)
  );
}

function getScope(context, node) {
  const { sourceCode } = context;
  return sourceCode && sourceCode.getScope ? sourceCode.getScope(node) : context.getScope();
}

/** the variable an identifier refers to from the scope of `node`, if declared */
function findVariable(scope, name) {
  for (let current = scope; current; current = current.upper) {
    const variable = current.set.get(name);
    if (variable) return variable;
  }
  return null;
}

module.exports = {
  meta: {
    type: 'problem',
    docs: {
      description: 'Disallow reassigning the draft parameter of an RTK case reducer without returning a value',
    },
    schema: [],
    messages: {
      reassigned:
        'Reassigning the draft parameter alone does not replace Redux state. Mutate the draft directly or return replacement state.',
      reassignedInWrapper:
        'Reassigning the draft parameter alone does not replace Redux state, and this wrapper ignores returned values. Mutate the draft directly.',
    },
  },
  create(context) {
    // one entry per function being traversed; `reducer` is set only for inline case reducers
    const functionStack = [];

    function enterFunction(node) {
      const [firstParam] = node.params;
      const isTracked = isCaseReducerFunction(node) && firstParam && firstParam.type === 'Identifier';
      functionStack.push({
        reducer: isTracked
          ? {
              functionNode: node,
              draftName: firstParam.name,
              returnIgnored: isReturnDiscardingWrapperCall(node),
              reassignments: [],
              returnsValue: false,
            }
          : null,
      });
    }

    function exitFunction() {
      const { reducer } = functionStack.pop();
      if (!reducer || reducer.returnsValue) return;
      const messageId = reducer.returnIgnored ? 'reassignedInWrapper' : 'reassigned';
      for (const node of reducer.reassignments) {
        context.report({ node, messageId });
      }
    }

    function currentReducer() {
      const current = functionStack.at(-1);
      return current ? current.reducer : null;
    }

    return {
      ArrowFunctionExpression: enterFunction,
      'ArrowFunctionExpression:exit': exitFunction,
      FunctionExpression: enterFunction,
      'FunctionExpression:exit': exitFunction,
      FunctionDeclaration: enterFunction,
      'FunctionDeclaration:exit': exitFunction,
      ReturnStatement(node) {
        const reducer = currentReducer();
        if (reducer && !reducer.returnIgnored && isValueReturn(node.argument)) reducer.returnsValue = true;
      },
      AssignmentExpression(node) {
        const reducer = currentReducer();
        if (!reducer) return;
        const isStandalone = node.parent.type === 'ExpressionStatement';
        const isPlainIdentifierWrite =
          node.operator === '=' && node.left.type === 'Identifier' && node.left.name === reducer.draftName;
        if (!isStandalone || !isPlainIdentifierWrite) return;
        // a block-local variable of the same name is not the parameter
        const variable = findVariable(getScope(context, node), node.left.name);
        const isParameterWrite =
          variable && variable.defs.some((def) => def.type === 'Parameter' && def.node === reducer.functionNode);
        if (isParameterWrite) reducer.reassignments.push(node);
      },
    };
  },
};
