/*
 * Copyright Elasticsearch B.V. and/or licensed to Elasticsearch B.V. under one
 * or more contributor license agreements. Licensed under the Elastic License
 * 2.0 and the Server Side Public License, v 1; you may not use this file except
 * in compliance with, at your election, the Elastic License 2.0 or the Server
 * Side Public License, v 1.
 */

/**
 * A quantity at one position along the flow.
 * @alpha
 */
export interface FlowNode {
  id: string;
  depth: number;
  value: number;
  label: string;
  category: string;
}

/**
 * A quantity that moves from one node to another.
 * @internal
 */
export interface FlowLink {
  source: string;
  target: string;
  value: number;
}

/**
 * Nodes and the links between them. Nodes that share a depth are listed in stacking order.
 * @internal
 */
export interface FlowGraph<N extends FlowNode = FlowNode> {
  nodes: N[];
  links: FlowLink[];
}
