# CoCreate Canvas

CoCreate Canvas provides a serializable graphical document rendered to a native Canvas 2D surface. The graphical objects are separate from the browser DOM and expose a small DOM-like tree API.

```html
<canvas canvas='{"width":800,"height":600,"objects":[{"type":"rectangle","id":"box","width":200,"height":100,"fill":"red"}]}'></canvas>
<script src="CoCreate-canvas.min.js"></script>
```

Canvas elements with a `canvas` attribute initialize automatically. The package entry also exports `init(root)`, `initElement(canvas, initial, options)`, `createDocument(canvas, options)`, `register(type, definition)`, and `destroy(canvas)`.

```js
const canvas = document.querySelector('canvas');
const document = canvas.canvasDocument;
const box = document.querySelector('#box');

box.fill = 'blue';
document.appendChild(box.cloneNode(true));
const snapshot = canvas.getValue();
canvas.render(snapshot);
```

## Graphical document API

Documents create and manage graphical nodes with `createElement`, `appendChild`, `insertBefore`, `removeChild`, and `remove`. Query with `querySelector`, `querySelectorAll`, `getElementById`, or the indexed `getObject(id)`. `cloneNode`, `getBoundingClientRect`, `elementFromPoint`, and `elementsFromPoint` are also available. Children collections are snapshots; use the tree methods for structural changes.

Selectors support one simple type, `*`, id, class, or attribute selector at a time, including combinations such as `rectangle#box.active[locked]`. Combinators and pseudo selectors are not supported. Properties are reactive, and `CanvasMutationObserver` delivers batched attribute and child-list records. `CanvasEvent` supports capture, bubbling, and cancellation within the graphical tree.

### Native type and property coverage

| Type | Type-specific serializable properties | Fill / stroke behavior | Geometry and hit testing |
| --- | --- | --- | --- |
| `rectangle` | `width`, `height` | Fill and/or stroke; fast fill path for simple filled rectangles | Exact fill bounds; native stroke hit testing |
| `circle` | `radius` | Fill and/or stroke | Exact radial fill hit testing and native stroke hit testing |
| `ellipse` | `centerX`, `centerY`, `radiusX`, `radiusY`, `rotation` in radians | Fill and/or stroke | Rotated ellipse bounds and precise fill/stroke hit testing |
| `line` | `x1`, `y1`, `x2`, `y2` | Stroke by default; fill can be explicitly supplied | Stroke-width-aware bounds and segment hit testing |
| `polyline` | `points: [[x,y], ...]` | Open path, stroke by default; fill can be explicit | Point-derived bounds and native stroke hit testing |
| `polygon` | `points: [[x,y], ...]` | Closed path, fill and optional stroke | Point-derived bounds; native fill/stroke hit testing |
| `path` | `commands: [[method, ...args], ...]`, `fillRule` | Fill and/or stroke | Conservative command bounds and native path hit testing |
| `text` | `text`, `font`, `maxWidth` | Fill and/or stroke text | Canvas text metrics for bounds; bounds-based hit testing |
| `image` | `src`, `width`, `height`, `crop` | Native image drawing; no shape fill/stroke | Image rectangle bounds and hit testing |
| `group` | `children`, optional `clipPath` | No direct paint; applies transforms/clipping to descendants | Descendant geometry and clipping-aware hit testing |

Every object inherits shared `CanvasObject` behavior for path painting, fill/stroke rules, and hit testing. Shared transform properties are `x`, `y`, `rotate` (degrees), `scaleX`, and `scaleY`. Shared state and paint properties are `hidden`, `pointerEvents`, `fill`, `stroke`, `fillRule`, `strokeWidth`, `opacity`, and `blend`; `clipPath` accepts serializable path commands. `lineDash` maps to `setLineDash`. Other native Canvas 2D context properties are applied when the running browser exposes their setters, including line caps/joins, shadows, compositing, filters, image smoothing, and text alignment/baseline/direction.

Native paint objects are not JSON values, so use serializable descriptors: `{ "type":"linear-gradient", "x0":0, "y0":0, "x1":100, "y1":0, "stops":[[0,"red"],[1,"blue"]] }`; `radial-gradient` uses `x0`, `y0`, `r0`, `x1`, `y1`, `r1`; `conic-gradient` uses `x`, `y`, `angle`; and `pattern` uses `src`, optional `repetition`, and optional six-number `transform`. Gradient stops are `[offset, color]` pairs. Paths and clipping paths use serializable command arrays, with supported methods `moveTo`, `lineTo`, `quadraticCurveTo`, `bezierCurveTo`, `arc`, `arcTo`, `ellipse`, `rect`, `roundRect`, and `closePath`. Pattern sources use the same URL/data URL and browser loading/CORS rules as images.

Custom types can provide `buildPath(context)`, `draw(context, runtime)`, `localBounds(context, runtime)`, and `containsPoint(x, y, context)` methods. Image objects remain cached until the canvas is destroyed, so call `destroy(canvas)` when removing an initialized canvas permanently.

The HTML canvas remains a native DOM canvas. CoCreate Events and Position can observe its native DOM events; Resize can change its CSS box, which hit testing maps back to the canvas pixel size. Elements and Editor continue to operate on HTML elements and attributes; graphical nodes are not DOM children, so use the Canvas document API and `getValue()`/`render()` to connect them to an editor or data binding. The canvas initializer only owns graphical-document setup. It does not import or initialize those modules, and its `CanvasEvent` is scoped to the graphical tree.

The package uses UUIDv7 from `@cocreate/utils` for object identity. Applications embedding the package need the standard Canvas 2D API, `requestAnimationFrame`, and `Image` support. The optional UUID provider can be injected through `createDocument` or `initElement` options.

## Development

```sh
npm test
npm run test:browser
npm run build
npm run benchmark
npm run benchmark:browser
npm run profile:memory
```

All JavaScript tests, benchmarks, and memory profiling scripts live in `test/`; recorded outputs live in `test/results/`. The browser suite and profiling scripts use Playwright Core and Chromium. Set `CHROMIUM_PATH` if Chromium is installed elsewhere. `test/benchmark.mjs` reports median and p95 Node measurements for 100, 1,000, 10,000, and 100,000 objects. `test/browser-benchmark.mjs` measures initialization, redraw, hit testing, drag frame intervals, and sampled render CPU. It measures the current bundle by default; set `BENCH_BUNDLE_PATH` and `BENCH_LABEL` to compare a saved bundle. `test/memory-profile.mjs` uses Chromium heap collection before and after scene destruction.

The latest regression transcript and native API browser and memory benchmark outputs are recorded in [`test/results/`](test/results/).

`npm run test:browser` runs both the integration suite and `test/browser-type-test.mjs`, which verifies all built-in types against the generated production bundle in Chromium with pixel-level rendering assertions.

## Integrated V12 rendering optimization (before native API expansion)

The following V12 before/after measurements document the rendering optimization pass completed before the native type expansion below. They use Node 26 and Chromium 1255. Each browser size used one warm-up and three timed initializations; redraw timings use 25 samples, and drag timing covers 30 animation frames. Times are medians, with p95 in parentheses where shown.

| Scene size | Browser init median | Full redraw median (p95) | Full miss hit test median | Drag frame interval median (p95) |
| ---: | ---: | ---: | ---: | ---: |
| 100 | 4.7 → 5.3 ms | 0.8 → 0.6 ms (1.5 → 1.1 ms) | 0.6 → 0.4 ms | 16.7 → 16.7 ms (16.8 → 16.8 ms) |
| 1,000 | 22.6 → 18.2 ms | 10.7 → 5.8 ms (26.2 → 8.0 ms) | 4.2 → 1.9 ms | 16.7 → 16.7 ms (33.4 → 16.8 ms) |
| 10,000 | 225.1 → 198.2 ms | 95.3 → 57.7 ms (134.1 → 65.6 ms) | 26.4 → 23.5 ms | 100.1 → 66.7 ms (216.6 → 133.4 ms) |
| 100,000 | 4,006.8 → 3,356.6 ms | 1,093.7 → 623.2 ms (1,461.6 → 721.4 ms) | 253.1 → 202.4 ms | 1,183.3 → 666.6 ms (1,566.6 → 966.6 ms) |

The separate Node data-model benchmark used five repetitions and reports median (p95) at 100,000 objects:

| Operation | Before | After |
| --- | ---: | ---: |
| Create and initialize | 8,169 (8,573) ms | 8,297 (9,366) ms |
| Indexed retrieval | 7.94 (8.41) µs | 7.34 (9.18) µs |
| `querySelectorAll` | 67.8 (81.8) ms | 72.2 (75.3) ms |
| Reactive mutation | 2.48 (3.07) µs | 2.27 (2.63) µs |
| Observed mutation | 3.43 (4.85) µs | 3.35 (3.97) µs |
| Full miss hit test | 273.1 (275.0) ms | 281.3 (284.7) ms |
| Nested full miss hit test | 240.5 (245.9) ms | 248.8 (293.4) ms |
| Serialize and reconstruct | 8,820 (9,594) ms | 8,593 (9,484) ms |

The optimization targets Canvas rendering, so the Node-only timings remain broadly similar; selector and hit-test variations are not wins from this rendering pass and need workload-specific profiling before further optimization.

That pass restored tree shaking for the entry module, reducing the production bundle from 102,876 to 21,253 minified bytes (79.3% smaller), and replaced per-node matrix construction with direct Canvas transforms. Rectangle filling uses `fillRect` while retaining the rectangle in the current path for custom drawing compatibility. Simple top-level filled rectangles use a guarded fast path that skips per-object context save/restore and transform setup. It applies only when there are no children, strokes, transforms, or extra own properties; other objects use the normal renderer. At 10,000 objects the redraw median fell 39.5%; at 100,000 it fell 43.0%.

Before the pass, webpack pulled in the 174,304-byte `@cocreate/utils` browser barrel and its broad export graph even though Canvas only uses UUID. That optimized bundle contained the Canvas entry, adapter, engine, and the 3,480-byte UUID implementation, without adding runtime dependencies. At that stage `engine.mjs` was 22,087 bytes (20,812 before); `canvas.mjs` was 3,576; `index.js` 930; and `webpack.config.js` 3,239 (3,099 before).

At that stage the production bundle was 21,253 minified bytes and 7,468 gzip bytes, down from 102,876 and 30,360 bytes. A forced-GC Chromium profile at 100,000 objects measured 61.58 MiB heap growth before and 61.50 MiB after; destroy reclaimed 59.39 MiB and 59.31 MiB respectively, leaving about 3.4 MiB after destruction. The rendering optimization did not materially increase retained scene memory. In the 12-redraw CPU sample at 10,000 objects, per-object Canvas `save` was no longer among the hot functions; sampled `fillRect` time was 47 ms and total sampled `redraw` time 38 ms.

To reproduce the before/after browser comparison, save the integrated V12 bundle before rebuilding, then run `BENCH_BUNDLE_PATH=/path/to/saved.js BENCH_LABEL=before npm run benchmark:browser` and `BENCH_LABEL=after npm run benchmark:browser`. The Node benchmark accepts an engine module path as its first argument.

## Native type audit follow-up

The native type and property audit adds ellipse, line, polyline, polygon, and path, consolidates shape path painting and hit testing on `CanvasObject`, and adds serializable gradient/pattern paints and group clipping. Against the preceding integrated V12 build, the final Chromium medians were:

| Scene size | Initialization | Full redraw (p95) | Full miss hit test | Drag frame interval |
| ---: | ---: | ---: | ---: | ---: |
| 10,000 | 198.2 → 172.8 ms | 57.7 → 50.7 ms (65.6 → 75.8 ms) | 23.5 → 17.6 ms | 66.7 → 66.6 ms (133.4 → 66.8 ms) |
| 100,000 | 3,356.6 → 3,458.9 ms | 623.2 → 573.3 ms (721.4 → 622 ms) | 202.4 → 179.9 ms | 666.6 → 583.3 ms (966.6 → 749.9 ms) |

This audit increased `engine.mjs` from 22,087 to 30,053 bytes. The final bundle is 27,617 minified bytes and 9,412 gzip bytes; it still tree-shakes `@cocreate/utils` to UUID and adds no runtime dependencies. The shared node state caches clip and stroke flags so full-scene hit tests avoid repeated property probes. A forced-GC Chromium profile at 100,000 objects measured 62.62 MiB scene heap growth, reclaimed 60.43 MiB on destroy, and retained 3.43 MiB afterward. The uncollected heap reported during repeated browser benchmark scene setup is noisy; use the forced-GC profile for retained-memory comparisons. All regression and native type tests pass, including production-bundle execution in Chromium.
