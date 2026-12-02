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
 * and nested functions are ignored.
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
    },
  },
  create(context) {
    // one entry per function being traversed; `reducer` is set only for inline case reducers
    const functionStack = [];

    function enterFunction(node) {
      const [firstParam] = node.params;
      const isTracked = isCaseReducerFunction(node) && firstParam && firstParam.type === 'Identifier';
      functionStack.push({
        reducer: isTracked ? { draftName: firstParam.name, reassignments: [], returnsValue: false } : null,
      });
    }

    function exitFunction() {
      const { reducer } = functionStack.pop();
      if (!reducer || reducer.returnsValue) return;
      for (const node of reducer.reassignments) {
        context.report({ node, messageId: 'reassigned' });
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
        if (reducer && node.argument) reducer.returnsValue = true;
      },
      AssignmentExpression(node) {
        const reducer = currentReducer();
        if (!reducer) return;
        const isStandalone = node.parent.type === 'ExpressionStatement';
        const isDraftReassignment =
          node.operator === '=' && node.left.type === 'Identifier' && node.left.name === reducer.draftName;
        if (isStandalone && isDraftReassignment) reducer.reassignments.push(node);
      },
    };
  },
};
