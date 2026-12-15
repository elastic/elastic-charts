# Flow charts

A flow chart shows how a quantity moves between nodes. This directory holds the `flow` chart type. Its first spec is the funnel. A Sankey is the planned extension, and the design below is shaped so that it can be added without reworking the funnel.

A funnel is the simplest flow: it is linear, and each step has at most two nodes, what stayed and what dropped off.

## Vocabulary

| Term | Meaning | In a funnel |
| --- | --- | --- |
| **node** | A quantity at one position along the flow | Up to two per row: `retained` and `dropped` |
| **link** | A quantity that moves from a `source` node to a `target` node | One between each pair of adjacent `retained` nodes |
| **graph** | The nodes and the links between them | Built from the rows by the transform |
| **depth** | The position of a node along the flow, starting at 0 | The index of the row |
| **value** | The size of a node or a link | The row value, or the amount lost |
| **category** | What a node counts. Nodes of a category share a default color | `retained` or `dropped` |
| **share** | The value of a node as a ratio of a reference value | `share.prev` and `share.first` |

- `share.prev` is relative to the `retained` value at the previous depth. The first depth is its own reference.
- `share.first` is relative to the `retained` value at the first depth.
- Both are `NaN` when the reference is 0, and both can exceed 1 after an increase.

## Pipeline

The chart is a chain of plain functions, each behind a cached selector. The steps map to the layers of the grammar of graphics.

| Step | Grammar of graphics layer | Funnel | Shared with a Sankey |
| --- | --- | --- | --- |
| Rows and accessors | Data | `Funnel` spec | No: a Sankey takes nodes and links |
| Rows to graph | Statistic | `funnelTransform` | No |
| Graph to positions | Scale, position, coordinates | `layoutFunnel` | The output shape |
| Positions to marks | Geometry, guides | Nodes, links, labels | Yes |
| Pointer to node | | Picking, tooltip, events | Yes |

Only the first three steps know they are dealing with a funnel. Everything after the layout reads positioned nodes and links, plus `category` for the color.

The layout adds positions to the graph, in screen coordinates: `x0`, `x1`, `y0` and `y1` on each node, and a `source` side and a `target` side on each link. Orientation is resolved in the layout: it works along a depth axis and a value axis and maps them to screen x and y at the end. After the layout, only the shape of a link depends on the orientation, because its sides bend along the direction of the flow.

## Types

Shared, in `types.ts`:

```ts
interface FlowNode { id: string; depth: number; value: number; label: string; category: string }
interface FlowLink { source: string; target: string; value: number }
interface FlowGraph<N extends FlowNode = FlowNode> { nodes: N[]; links: FlowLink[] }

// what a layout returns
interface FlowNodeGeometry<N> { node: N; x0: number; y0: number; x1: number; y1: number }
interface FlowLinkGeometry { link: FlowLink; source: [Point, Point]; target: [Point, Point] }
interface FlowLayout<N> { nodes: FlowNodeGeometry<N>[]; links: FlowLinkGeometry[] }
```

Funnel only, in `funnel/types.ts`:

```ts
interface FunnelNode extends FlowNode {
  category: 'retained' | 'dropped'; // narrows the category of FlowNode
  share: { prev: number; first: number };
}
```

Every node has a `category`, and it decides the default color of the node. It does not decide stacking: the nodes of a depth stack in the order the graph lists them.

## The funnel transform

`funnelTransform(data, labelAccessor, valueAccessor, depthAccessor?)` turns rows into a `FlowGraph<FunnelNode>`. For the values 2500, 630, 351:

```
depth 0                depth 1                depth 2

                       dropped 1870           dropped 279
retained 2500 ──630──► retained 630 ──351──►  retained 351
```

- Each row gives one `retained` node holding the row value.
- From the second row on, a `dropped` node holds `previous - current`. It is left out when that is not above 0.
- Each pair of adjacent `retained` nodes gets one link with the value `min(previous, current)`.
- Both nodes of a row carry the label of the row. `category` tells them apart.
- Nodes are listed by depth, `retained` before `dropped`. That is the stacking order: `retained` sits at the baseline.
- No stage is skipped: `depth` runs over the stages in order. Each node leads back to its row on its own: `datum` is the row, and `row` its index in `data`.
- A value that is not a positive finite number counts as 0. That includes numeric strings.

`depthAccessor` orders the rows into the stages: a stable ascending sort by the value it reads from a row, or the rows as given when the spec has no `depthAccessor`. The stage order can differ from `data`, which is why a node carries its own `datum` and `row` — `depth` says where a node is in the funnel, never where its row is in `data`.

## The funnel layout

`layoutFunnel(graph, area, { orientation, align, extraGap }, style)` positions the graph within `area` and returns a `FlowLayout`. `orientation` and `align` come from the spec. `style` is the part of the flow theme the layout reads (`FlowLayoutStyle`).

The flow runs along the depth axis, and values are measured along the value axis.

| Orientation | Flow | Value axis |
| --- | --- | --- |
| `horizontal` | Left to right | Bottom to top |
| `vertical` | Top to bottom | Left to right |

`align` names the screen edge the straight side of the funnel sits on, in reading order:

| Align | Edge | Horizontal | Vertical |
| --- | --- | --- | --- |
| `start` (default) | First in reading order | Top | Left |
| `end` | Last in reading order | Bottom | Right |

Nodes always stack away from the edge they are aligned to, so the first node of a depth (`retained` in a funnel) sits against it, and that edge stays straight.

There is no `center` yet. 

- A band scale (`ScaleBand`) divides the depth axis into equal steps, one per depth. `style.depthPadding` is the empty part of the axis, as a ratio of a step:
  - `inner` is the space between two depths, which is where the links and the labels go.
  - `outer` is the space before the first depth and after the last.
  - The nodes of a depth take the rest of its step, `1 - inner`.
- `extraGap` reserves one more inner gap, sized like the others, `leading` (before the first depth) or `trailing` (after the last), so every label has a gap with the same room: trailing for a horizontal funnel, where labels follow their depth, and leading for a vertical one, where they precede it.
- One value scale is shared by all depths: the depth with the largest total fills the value axis.
- The nodes of a depth stack in the order the graph lists them. `style.nodeGap` keeps them apart, in pixels: it is centered on the edge two nodes share and each gives up half of it, so the outer edges of a stack stay where the values put them. A node thinner than its share of the gap collapses to nothing.
- A link joins the facing sides of its two nodes and spans the full extent of each, gap included, which is what makes a link taper.
- The layout reads only the fields of `FlowNode`. It does not look at `category` or `share`.

## Labels

From the second depth on, each node wears its **share**, relative to the first depth by default (`funnel.share.reference: 'first' | 'prev'`), so the shares add up along the funnel:

The selector (`getLabels`) returns positioned texts (`FlowLabels`), each resolved to the font it is drawn with, and `renderFlow` just paints them: like the layout, the drawing does not know what the pieces mean.

## The spec and the theme

`Funnel` (`funnel/spec.ts`) is a spec of the `flow` chart type:

| Prop | Meaning |
| --- | --- |
| `data` | The steps of the funnel, in order |
| `labelAccessor`, `valueAccessor` | The label and the value of a row |
| `depthAccessor` | Optional. Sorts the rows, without it `data` is taken as given |
| `orientation` | `horizontal` (default) or `vertical` |
| `align` | `start` (default) or `end` |
| `color` | Optional. `(node, datum) => Color \| undefined` |
| `valueFormatter` | Optional. Formats the value a label shows. Defaults to `String` |

`theme.flow` (`theme.ts`) holds the style:

| Setting | Meaning |
| --- | --- |
| `depthPadding` | `{ inner, outer }`, read by the layout |
| `depthBandwidth` | Optional. Fixes the width of the band of a depth in pixels; the gaps absorb the rest of the area |
| `nodeGap` | The gap between the nodes of a depth, in pixels, read by the layout |
| `node` | How a node is painted: `fill`, `stroke` and `strokeWidth`. The same for every node. `strokeWidth` is 0 by default |
| `link.opacity` | The opacity of a link, stroke included |
| `link.fill` | The fill of a link. `ColorVariant.Series` (default) is the gradient between its two nodes |
| `link.stroke`, `link.strokeWidth` | The outline of a link. `strokeWidth` is 0 by default |
| `label` | The labels: `visible`, the base font (bold, names the depth), `fontSize`, `padding`, and `valueFont`, what the value line changes about the base font. Hiding them also drops the extra gap and the shares |
| `funnel` | The parts of the style only a funnel reads. Everything above is shared |
| `funnel.nodeColors` | The default color of a node, by its category |
| `funnel.share` | The shares on the nodes, retained and drop-off: `visible`, the `reference` value they are relative to (`first` or `prev`), and a `textColor` that can be `Adaptive` |

The color of a node and the way it is painted are two separate things, as they are for a series of the XY chart.

- The **color** of a node is what `color` returns for it. When that is `undefined`, or there is no `color`, it is `theme.flow.funnel.nodeColors[node.category]`. This is where a palette goes: `color` sees `node.depth`, `node.share` and the row.
- The **paint** of a node is `theme.flow.node`, and it does not know about categories or data. Its `fill` and `stroke` are a `Color` or a `ColorVariant`: `ColorVariant.Series` stands for the color of the node, and `ColorVariant.None` for no paint. The default is a `Series` fill and no stroke: the nodes of a depth are kept apart by `nodeGap`, not by an outline.

The same holds for `link.fill` and `link.stroke`, where `ColorVariant.Series` is a gradient along the flow, from the color of the source node of the link to the color of its target node. A `Color` gives every link the same flat paint.

## Drawing

`renderFlow` (`renderer/render_flow.ts`) draws a `FlowLayout` through the `Painter`, so it works on canvas and on SVG. The area it draws in is the chart without `theme.chartMargins`.

- Links are drawn first, then nodes, then labels on top.
- A node is a rectangle filled with its color. There is no stroke by default. When there is one, it is drawn inside the rectangle, so the size of the node still matches its value, and a node thinner than two strokes gets none, so the stroke never covers the fill. An inner stroke is not a good separator: the links attach to the edge of the node, not to the edge of what is left of its fill.
- A link is drawn with a brush (`brush`): two straight ends, the segments on its two nodes, and two long edges that are curves that leave and arrive along the direction of the flow. The edges are offset across the flow axis, which lets the width change (funnel). A Sankey should use a brush perpendicular to the curve, so the width stays constant.
- A link is filled with `theme.flow.link.fill`, by default the gradient along the flow from the color of its source node to the color of its target node, at `theme.flow.link.opacity`.

## Decisions

- **The split between funnel and Sankey is the transform, not the layout.** Once the rows are a graph, little about the layout is specific to a funnel. A funnel and a Sankey both use one value scale for all depths.
- **Links taper.** A link runs from the full extent of one `retained` node to the full extent of the next, which gives the funnel its shape. A Sankey link has a constant width.
- **There is no link into a `dropped` node.** The taper already shows the loss, and the `dropped` node sits right on top of the `retained` one, so that link would have nothing to draw.
- **Links are decorative.** Only nodes are picked, so only nodes have tooltips and events.
- **`align` is named in reading order**, not along the value axis: `start` is the top or the left of the chart, whatever the orientation.
- **A horizontal label follows its depth, a vertical one heads it.** Horizontal text in a vertical gap reads naturally above what it describes; in a horizontal funnel the gap after a depth is where its flow goes, so the label follows.

