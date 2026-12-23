# Flow charts

The `flow` chart type draws quantities that move between nodes along an axis. Its only spec is `Funnel`: a linear flow where each step keeps part of the previous step and loses the rest.

The model of nodes, links and depths is general enough for other flows, such as a Sankey, but only the funnel is implemented. Everything public is `@alpha`.

## Vocabulary

| Term | Definition | In a funnel |
| --- | --- | --- |
| **node** | A quantity at one depth | Up to two per step: `retained` and `dropped` |
| **link** | A quantity moving from a source node to a target node | One between each pair of adjacent `retained` nodes |
| **graph** | Nodes and the links between them | Built from the rows of the spec |
| **depth** | The position of a node along the flow, from 0 | The index of the step. The user-facing API says **step** |
| **value** | The size of a node or a link | The row value, or the amount lost |
| **status** | What a node counts. Nodes of a status share a label and a default color | `retained` or `dropped` |
| **ratio** | A node value relative to a reference value | Relative to the first step, or to the previous one |
| **orientation** | The direction of the flow | From the `Settings` `rotation` |
| **align** | The screen edge the straight side of the funnel sits on | `start` or `end` |

```
step 0                 step 1                 step 2

                       dropped 1870           dropped 279
retained 2500 ──630──► retained 630 ──351──►  retained 351
```

## How it is built

Rendering is a chain of independent stages, each cached:

1. **Transform.** The spec becomes a `FlowGraph`: nodes, and links between them.
2. **Layout.** The graph becomes a `FlowLayout`: a rectangle for each node, and for each link the segment where it leaves its source node and the one where it enters its target node.
3. **Style and labels.** Each node gets a `FlowNodeStyle`, and the chart produces `FlowLabels`: every text with its position and font, already fitted to the room it has.
4. **Drawing.** Links, then nodes, then texts, through the `Painter`.

Each flow chart implements the first three stages (the funnel ones live in `funnel/`). Drawing is shared.

## Funnel model

- Each step gives a `retained` node with the row value.
- From the second step on, a `dropped` node holds what was lost since the previous step. It is left out when nothing was lost.
- A link joins each pair of adjacent `retained` nodes, with the value that carried over.
- A value that is not a positive finite number counts as 0.
- Both nodes of a step carry the step label and the row they come from.

The step order matters, not just for display: the first step is the reference for "ratio of first", and each step is compared to the one before it. By default, steps keep the order of `data`. They can be sorted by a predicate on the step key, or picked and ordered by an explicit list of keys. Because the order can differ from `data`, each node keeps its own row and that row's index.

Ratios are `NaN` when the reference is 0, and can exceed 1 after an increase.

## Geometry

The layout works on two axes, the **depth axis** along the flow and the **value axis** across it, and maps them to screen x and y at the end.

| `rotation` | Flow | Value axis |
| --- | --- | --- |
| `0`, `180` | Left to right | Vertical |
| `90`, `-90` | Top to bottom | Horizontal |

Steps always read in order, so `180` and `-90` draw like `0` and `90`. `align` chooses the edge instead:

| `align` | Horizontal | Vertical |
| --- | --- | --- |
| `start` (default) | Top | Left |
| `end` | Bottom | Right |

- The depth axis is a band scale, one band per step. The gaps between bands hold the links and the labels.
- All steps share one value scale, so node sizes compare across the funnel.
- The nodes of a step stack away from the aligned edge, `retained` first, so that edge stays straight.
- A link spans the whole facing side of both of its nodes, inset from each node by `linkGap`, so it tapers. A Sankey link keeps a constant width and would need a different path.

## Labels

- Each step is labeled in the gap next to it: after it when the flow is horizontal, before it when vertical.
- A label has a name and a formatted value, stacked when horizontal and on one line when vertical.
- From the second step on, nodes show their formatted ratio, inside the node when it fits. A ratio that no longer fits its band moves into the gap alongside its absolute value; the others stay on their nodes.
- Text never rotates. It wraps, truncates with an ellipsis, or is left out when it can't fit.

## Styles

- A node is painted with what the spec `color` returns for it, or with the theme fill of its status.
 
- Links default to a gradient from the color of their source node to the color of their target node.

## Interaction and accessibility

- Only nodes are interactive. Links are decorative.
- Hovering a node highlights it and shows a tooltip with every node of its step.
- Click and hover events carry the funnel node, including its status, ratios and row.
- Screen readers get a table with one row per step and columns for each status's value and ratios.
