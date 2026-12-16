# Flow charts

A flow chart shows how a quantity moves between nodes. This directory holds the `flow` chart type, and the funnel is its only spec so far. A funnel is the simplest flow: it is linear, and each step has at most two nodes, what stayed and what dropped off.

A Sankey is a likely extension. Some of the code is written with that in mind, mostly the types the steps exchange, but nothing has been built for it yet. How much would really carry over is an open question, and some of it will probably only become clear once a second chart kind exists.

## Vocabulary

| Term | Meaning | In a funnel |
| --- | --- | --- |
| **node** | A quantity at one position along the flow | Up to two per row: `retained` and `dropped` |
| **link** | A quantity that moves from a `source` node to a `target` node | One between each pair of adjacent `retained` nodes |
| **graph** | The nodes and the links between them | Built from the rows by the transform |
| **depth** | The position of a node along the flow, starting at 0 | The index of the step. The funnel API uses step |
| **value** | The size of a node or a link | The row value, or the amount lost |
| **category** | What a node counts. Nodes of a category share a default color | `retained` or `dropped` |
| **percentage** | The value of a node as a ratio of a reference value | `percentage.prev` and `percentage.first` |

- `percentage.prev` is relative to the `retained` value at the previous depth. The first depth is its own reference.
- `percentage.first` is relative to the `retained` value at the first depth.
- Both are `NaN` when the reference is 0, and both can exceed 1 after an increase.

## How it works

The chart is a chain of plain functions, each behind a cached selector:

| Step | Function | Returns |
| --- | --- | --- |
| Rows to graph | `funnelTransform` | `FlowGraph<FunnelNode>` |
| Graph to positions | `layoutFunnel` | `FlowLayout` |
| Positions to labels | `funnelLabels` | `FlowLabels` |
| Drawing | `renderFlow` | Paints through the `Painter` |

The first three steps are funnel code. What they return is generic: a graph of nodes and links, the same graph with screen positions, and a list of positioned texts. `renderFlow` only reads those, so the drawing doesn't know it is drawing a funnel, apart from the shape of a link (see [Drawing](#drawing)).

The selectors in `state/` are funnel-specific for now: they read the `Funnel` spec and call the funnel functions directly. If a second chart kind comes, this is probably where it would have to choose.

## Types

Shared, in `types.ts`:

```ts
interface FlowNode { id: string; depth: number; value: number; label: string; category: string; datum: Datum }
interface FlowLink { source: string; target: string; value: number }
interface FlowGraph<N extends FlowNode = FlowNode> { nodes: N[]; links: FlowLink[] }

// what a layout returns
interface FlowNodeGeometry<N> { node: N; x0: number; y0: number; x1: number; y1: number }
interface FlowLinkGeometry { link: FlowLink; source: [Point, Point]; target: [Point, Point] }
interface FlowLayout<N> { nodes: FlowNodeGeometry<N>[]; links: FlowLinkGeometry[] }

// what the labels step returns
interface FlowText { text: string; x: number; y: number; align: 'left' | 'right' | 'center'; font: Font; fontSize: number }
interface FlowLabels { texts: FlowText[] }
```

Funnel only, in `funnel/types.ts`:

```ts
interface FunnelNode extends FlowNode {
  category: 'retained' | 'dropped'; // narrows the category of FlowNode
  percentage: { prev: number; first: number };
  index: number; // the index of `datum` in the spec `data`
}
```

Every node has a `category`, and it decides the default color of the node. It does not decide stacking: the nodes of a depth stack in the order the graph lists them.

## The funnel transform

`funnelTransform({ data, labelAccessor, valueAccessor, stepAccessor?, stepOrder? }, locale?)` turns rows into a `FlowGraph<FunnelNode>`. For the values 2500, 630, 351:

```
depth 0                depth 1                depth 2

                       dropped 1870           dropped 279
retained 2500 ──630──► retained 630 ──351──►  retained 351
```

- Each row gives one `retained` node holding the row value.
- From the second row on, a `dropped` node holds `previous - current`. It is left out when that is not above 0.
- Each pair of adjacent `retained` nodes gets one link with the value `min(previous, current)`.
- Both nodes of a row carry the label of the row. `category` tells them apart.
- Nodes are listed by depth, `retained` before `dropped`. That is the stacking order: `retained` sits against the aligned edge.
- A value that is not a positive finite number counts as 0. That includes numeric strings.

The order of the steps is not cosmetic: the first step is the reference of every `percentage.first`, and each `dropped` node and link compares a step to the one before it. The transform orders the rows first, then numbers them into depths:

- `stepOrder` is `dataIndex` by default, which keeps the rows as given.
- Any other `Predicate` sorts the rows by the key `stepAccessor` reads, through `getPredicateFn` and the chart locale, like the other chart types. The sort is stable.
- A list of keys keeps the rows whose key it lists, in its order, and leaves out the others. A key no row has is skipped, since there would be no row to give its node a `datum`. Keys match strictly: `1` is not `'1'`.
- `stepAccessor` defaults to `labelAccessor`, so a list can name the steps by their labels.

The step order can differ from `data`, which is why a node carries its own `datum` and `index`: `depth` says where a node is in the funnel, not where its row is in `data`.

## The funnel layout

`layoutFunnel(graph, area, { orientation, align, extraGap }, style)` positions the graph within `area` and returns a `FlowLayout`. `orientation` and `align` come from the spec, and `style` is the part of the flow theme the layout reads.

The layout works along a depth axis (the direction of the flow) and a value axis, and maps them to screen x and y at the end, so the steps after it don't need to know the orientation.

| Orientation | Flow | Value axis |
| --- | --- | --- |
| `horizontal` | Left to right | Bottom to top |
| `vertical` | Top to bottom | Left to right |

`align` names the screen edge the straight side of the funnel sits on, in reading order:

| Align | Horizontal | Vertical |
| --- | --- | --- |
| `start` (default) | Top | Left |
| `end` | Bottom | Right |

Nodes stack away from the aligned edge, so the first node of a depth (`retained`) sits against it and that edge stays straight. There is no `center` yet.

- A band scale divides the depth axis into one step per depth. `style.depthPadding` (`stepPadding` in the theme) is the empty part of the axis, as a ratio of a step: `inner` between two depths, where the links and labels go, and `outer` before the first depth and after the last.
- `style.depthBandwidth` (`stepBandwidth` in the theme), when set, fixes the width of a band in pixels instead.
- `extraGap` reserves one more inner gap, so every label has the same room: `trailing` for a horizontal funnel, where a label follows its depth, and `leading` for a vertical one, where it comes before it. It is only added when labels are visible.
- One value scale is shared by all depths
- `style.nodeGap` keeps stacked nodes apart. It takes room from the value axis
- A link joins the facing sides of its two nodes and spans the full extent of each, which is what makes it taper.
- The layout reads only the fields of `FlowNode`, not `category` or `percentage`.

The two scales are not specific to a funnel, and live in `layout/`, where another flow could use them:

- `depthScale(domain, range, bandwidth, padding, extraStep)` is the band scale of the depth axis
- `stackScale(stacks, range, padding)` returns a d3 linear scale shared by the stacks



## Labels

`funnelLabels` returns positioned texts, each already resolved to its font, and `renderFlow` just paints them.

- Text doesn't rotate: it truncates with an ellipsis or wraps, or is left out when it can't fit.

## The spec and the theme

`Funnel` (`funnel/spec.ts`) is a spec of the `flow` chart type:

| Prop | Meaning |
| --- | --- |
| `data` | The steps of the funnel |
| `labelAccessor`, `valueAccessor` | The label and the value of a row |
| `stepAccessor` | Optional. Reads the step key of a row. Defaults to `labelAccessor` |
| `stepOrder` | Optional. A `Predicate` (`dataIndex` by default), or a list of step keys |
| `orientation` | `horizontal` (default) or `vertical` |
| `align` | `start` (default) or `end` |
| `color` | Optional. `(node, datum) => Color \| undefined` |
| `valueFormatter` | Optional. Formats the value a label shows. Defaults to `String` |

`theme.flow` (`theme.ts`) holds the style. Most of it is written to be generic, and the parts only a funnel reads are under `theme.flow.funnel`:

| Setting | Meaning |
| --- | --- |
| `stepPadding` | `{ inner, outer }`, read by the layout |
| `stepBandwidth` | Optional. Fixes the width of a band in pixels |
| `nodeGap` | The gap between stacked nodes, in pixels |
| `node` | How a node is painted: `fill`, `stroke` and `strokeWidth` (0 by default) |
| `link` | How a link is painted: `fill`, `stroke`, `strokeWidth` (0 by default) and `opacity`, stroke included |
| `label` | `visible`, the base font (bold, for the name), `fontSize`, `padding`, and `valueFont`, what the value line changes about the base font |
| `funnel.nodeColors` | The default color of a node, by its category |
| `funnel.percentage` | `visible`, the `reference` (`first` or `prev`), and a `textColor` that can be `Adaptive` |

`stepPadding` and `stepBandwidth` fit the band layout of the funnel. A Sankey might want something different there, like a node width, but that's not decided.

The color of a node and the way it is painted are kept separate, as they are for a series of the XY chart:

- The **color** of a node is what `color` returns for it. When that is `undefined`, or there is no `color`, it is `theme.flow.funnel.nodeColors[node.category]`. This is where a palette goes: `color` sees `node.depth`, `node.percentage` and the row.
- The **paint** of a node is `theme.flow.node`, which doesn't know about categories or data. `ColorVariant.Series` stands for the color of the node, and `ColorVariant.None` for no paint. The default is a `Series` fill and no stroke: stacked nodes are kept apart by `nodeGap`, not by an outline.

The same goes for links, where `ColorVariant.Series` is a gradient along the flow from the color of the source node to the color of the target node. A `Color` gives every link the same flat paint.

## Drawing

`renderFlow` (`renderer/render_flow.ts`) draws through the `Painter`, so it works on canvas and on SVG. The area it draws in is the chart without `theme.chartMargins`.

- Links are drawn first, then nodes, then labels on top.
- A node is a rectangle filled with its color. When it has a stroke, the stroke is drawn inside the rectangle, so the size of the node still matches its value. A node thinner than two strokes gets none, so the stroke never covers the fill.
- A link is drawn with `brush`: two straight ends on its two nodes, and two long edges that curve along the direction of the flow. The edges are offset across the flow axis, which lets the width change from one end to the other. That suits a funnel. A Sankey link keeps a constant width, so it would probably need a brush that is perpendicular to the curve instead.

## Decisions

- **The funnel goes through a generic graph.** Rows become nodes and links first, and the layout, labels and drawing work from that. It costs a bit of indirection for a chart this simple, but it keeps the drawing generic and leaves room for other flows.
- **Links taper.** A link runs from the full extent of one `retained` node to the full extent of the next, which gives the funnel its shape.
- **There is no link into a `dropped` node.** The taper already shows the loss, and the `dropped` node sits right next to the `retained` one, so that link would have nothing to draw.
- **Links are decorative.** Only nodes are meant to be picked, so only nodes would have tooltips and events.
- **`align` is named in reading order**, not along the value axis: `start` is the top or the left of the chart, whatever the orientation.
- **A horizontal label follows its depth, a vertical one heads it.** In a vertical funnel, horizontal text reads naturally above what it describes. In a horizontal funnel, the gap after a depth is where its flow goes, so the label follows.
