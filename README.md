# CoCreate Canvas

CoCreate Canvas provides a serializable graphical document rendered to a native Canvas 2D surface. The graphical objects are separate from the browser DOM and expose a small DOM-like tree API.

```html
<canvas canvas='{"width":800,"height":600,"objects":{"box":{"type":"rectangle","id":"box","width":200,"height":100,"fill":"red"}}}'></canvas>
<script src="CoCreate-canvas.min.js"></script>
```

Canvas elements with a `canvas` attribute initialize automatically. The package entry also exports `init(root)`, `initElement(canvas, initial, options)`, `createDocument(canvas, options)`, `register(type, definition)`, and `destroy(canvas)`.

```js
const canvas = document.querySelector('canvas');
const document = canvas.canvasDocument;
const box = canvas.getObject('box');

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
| `image` | `src`, read-only `source`, `width`, `height`, `crop` | Native image, video, Canvas, File or Blob source drawing; no shape fill/stroke | Intrinsic or explicit source rectangle bounds and hit testing |
| `video` | `src`, read-only `source`, `width`, `height`, `crop` | Native video, image, Canvas, File or Blob source drawing; no shape fill/stroke | Intrinsic or explicit source rectangle bounds and hit testing |
| `group` | `children`, optional `clipPath` | No direct paint; applies transforms/clipping to descendants | Descendant geometry and clipping-aware hit testing |

Every object inherits shared `CanvasObject` behavior for path painting, fill/stroke rules, and hit testing. Shared transform properties are `x`, `y`, `rotate` (degrees), `scaleX`, and `scaleY`. Shared state and paint properties are `hidden`, `pointerEvents`, `fill`, `stroke`, `fillRule`, `strokeWidth`, `opacity`, and `blend`; `clipPath` accepts serializable path commands. `lineDash` maps to `setLineDash`. Other native Canvas 2D context properties are applied when the running browser exposes their setters, including line caps/joins, shadows, compositing, filters, image smoothing, and text alignment/baseline/direction.

Native paint objects are not JSON values, so use serializable descriptors: `{ "type":"linear-gradient", "x0":0, "y0":0, "x1":100, "y1":0, "stops":[[0,"red"],[1,"blue"]] }`; `radial-gradient` uses `x0`, `y0`, `r0`, `x1`, `y1`, `r1`; `conic-gradient` uses `x`, `y`, `angle`; and `pattern` uses `src`, optional `repetition`, and optional six-number `transform`. Gradient stops are `[offset, color]` pairs. Paths and clipping paths use serializable command arrays, with supported methods `moveTo`, `lineTo`, `quadraticCurveTo`, `bezierCurveTo`, `arc`, `arcTo`, `ellipse`, `rect`, `roundRect`, and `closePath`. Pattern sources accept image URLs, data URLs, Blob URLs, explicit selectors, File and Blob values, and native graphical objects that the browser accepts in `CanvasRenderingContext2D.createPattern()`.

## Graphical sources

Image nodes, video nodes, and pattern paints consume compatible graphical sources through the same Canvas resolver. `image` and `video` are consumer types; an HTML video, Canvas, ImageBitmap, File, or Blob can also be a pattern source when the browser accepts it in `createPattern()`.

| Declared source | `image` node | `video` node | Pattern paint |
| --- | --- | --- | --- |
| Relative, absolute, data, base64 data, or Blob URL string | Loaded as an image URL | Prefix with `url:` to load as video | Unprefixed string uses image loading; `url:` selects video loading |
| `selector:<CSS selector>` | Resolve the current matching DOM element | Resolve the current matching DOM element | Resolve the current matching DOM element |
| Legacy unprefixed selector string | Treated as an image URL | Treated as a selector for compatibility | Treated as an image URL |
| Native `HTMLImageElement`, `SVGImageElement`, `HTMLVideoElement`, `HTMLCanvasElement`, `OffscreenCanvas`, `ImageBitmap`, or `VideoFrame` | Pass the object directly | Pass the object directly | Pass directly when native `createPattern()` accepts it |
| `File` or `Blob` object | Internal image resource | Internal video resource | MIME type beginning `video/` selects video; other MIME types select image |

Image URL strings are passed through as URLs. A fragment such as `./icons.svg#play` remains part of the URL; it is not a DOM selector. Video URL strings require the explicit `url:` prefix, for example `url:/media/clip.webm` or `url:https://example.test/clip.mp4`. Unprefixed video strings remain CSS selectors for compatibility. The `selector:` prefix makes selector intent explicit for either node type. A missing or invalid explicit selector resolves to `null`; Canvas does not retry it as a network URL. Media type is not guessed from filename extensions. Use the node type, `url:` prefix, or File/Blob MIME type to select the intended loader.

Native support depends on the browser's `drawImage()` and `createPattern()` implementations. Canvas passes supported native sources directly to those APIs and does not promise that every browser can draw every listed native type.

### Declared and resolved sources

```js
const declared = object.src;
const resolved = object.source;
```

`src` retains the declaration: the original URL or selector string, or the same native object reference supplied by the application. `source` is a synchronous, read-only accessor for the resolved native graphical source. For a URL, File, or Blob resource, reading `source` can start loading and returns its native `HTMLImageElement` or `HTMLVideoElement` while it is still pending. For a selector, it queries the Canvas surface's current owning document each time. Missing selectors, unsupported values, and failed or destroyed internal resources return `null`.

Repeated compatible URL references share one internal resource per Canvas document. Repeated File or Blob references share the resource for that object and media type. Thus compatible video nodes and video patterns can expose the same native video element and playback state. Native references and selectors stay application-managed; Canvas does not create a wrapper around them.

## Resource readiness

`await canvas.canvasDocument.ready` waits for discovered internally managed graphical resources to settle and for pending redraw work to flush. Render the intended composition before awaiting readiness so its resources have been discovered:

```js
canvas.redraw();
await canvas.canvasDocument.ready;
const png = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
```

The promise covers internal image loading and decoding, internal video first drawable frame data, File and Blob resources, and resources used by patterns. A resource failure settles readiness; it does not reject the promise. Reading a graphical node's `source` is another existing way to discover an internal resource.

Readiness does not wait for playback to finish, future video frames, or externally supplied native sources to become drawable. Applications control external media readiness and request redraw after play, seek, or source updates. Canvas does not automatically start playback or schedule a continuous redraw loop.

Discovered resources stay in a per-document cache through source replacement and node removal. A stalled internal request may therefore delay readiness even if the resource is no longer visible. Hidden nodes are skipped by rendering and do not trigger source discovery until they become visible or another existing consumer, such as `source` access or a geometry calculation, reaches their source. Readiness does not traverse the whole document to find unseen or detached resources. Document destruction settles pending internal resources and releases the resources and object URLs owned by that document.

Custom types can provide `buildPath(context)`, `draw(context, runtime)`, `localBounds(context, runtime)`, and `containsPoint(x, y, context)` methods. Internally loaded image and video resources remain cached until the canvas is destroyed, so call `destroy(canvas)` when removing an initialized canvas permanently.

The HTML canvas remains a native DOM canvas. CoCreate Events and Position can observe its native DOM events; Resize can change its CSS box, which hit testing maps back to the canvas pixel size. Elements and Editor continue to operate on HTML elements and attributes; graphical nodes are not DOM children, so use the Canvas document API and `getValue()`/`render()` to connect them to an editor or data binding. The canvas initializer only owns graphical-document setup. It does not import or initialize those modules, and its `CanvasEvent` is scoped to the graphical tree.

The package uses UUIDv7 from `@cocreate/utils` for object identity. Applications embedding the package need the standard Canvas 2D API, `requestAnimationFrame`, and `Image` support. The optional UUID provider can be injected through `createDocument` or `initElement` options.

## Reusable compositions and native exports

A Canvas composition is an ordinary group and its graphical children. The declarative form uses the existing `canvas` JSON attribute. Its `objects` map keys become Canvas internal IDs, so `canvas.getObject('composition')` retrieves the matching connected object; an object's optional `id` property remains available to Canvas selectors. The lower-level loader also accepts child arrays. Image and pattern `src` values follow the browser's normal URL and CORS rules; the paths below are relative to `demo/reusable-compositions.html`.

```html
<canvas id="declarative" width="480" height="320" canvas='{
  "width": 480,
  "height": 320,
  "objects": {
    "composition": {
      "type": "group",
      "x": 20,
      "y": 18,
      "scaleX": 1.05,
      "clipPath": { "commands": [["rect", 0, 0, 280, 190]] },
      "objects": {
        "background": {
          "type": "rectangle", "width": 280, "height": 190,
          "fill": "#f1f3f6"
        },
        "layers": {
          "type": "group", "x": 14, "y": 12,
          "rotate": -2, "scaleY": 0.92, "opacity": 0.78,
          "objects": {
            "picture": {
              "type": "image", "src": "./assets/reusable-image.svg",
              "width": 96, "height": 96
            },
            "tile": {
              "type": "rectangle", "x": 104, "width": 150, "height": 120,
              "fill": {
                "type": "pattern", "src": "./assets/reusable-pattern.svg",
                "repetition": "repeat", "transform": [1, 0, 0, 1, 2, 2]
              }
            }
          }
        }
      }
    },
    "marker": {
      "type": "circle", "x": 430, "y": 38, "radius": 12, "fill": "#ef476f"
    }
  }
}'></canvas>
```

The equivalent programmatic composition uses `createElement` and the tree methods. It can use the same serializable properties and resource URLs:

```js
const canvas = CoCreate.canvas.initElement(
    document.querySelector('#programmatic'),
    { width: 480, height: 320, objects: [] }
);
const doc = canvas.canvasDocument;
const composition = doc.createElement('group', {
    x: 20, y: 18, scaleX: 1.05,
    clipPath: { commands: [['rect', 0, 0, 280, 190]] }
});
composition.appendChild(doc.createElement('rectangle', {
    width: 280, height: 190, fill: '#f1f3f6'
}));
const layers = doc.createElement('group', {
    x: 14, y: 12, rotate: -2, scaleY: 0.92, opacity: 0.78
});
layers.appendChild(doc.createElement('image', {
    src: './assets/reusable-image.svg', width: 96, height: 96
}));
layers.appendChild(doc.createElement('rectangle', {
    x: 104, width: 150, height: 120,
    fill: {
        type: 'pattern', src: './assets/reusable-pattern.svg',
        repetition: 'repeat', transform: [1, 0, 0, 1, 2, 2]
    }
}));
composition.appendChild(layers);
doc.appendChild(composition);
doc.appendChild(doc.createElement('circle', {
    x: 430, y: 38, radius: 12, fill: '#ef476f'
}));
```

The browser integration suite builds equivalent declarative and programmatic compositions and compares their decoded native PNG pixels. Groups can be deep-cloned within their owning document or imported into another document. Clones and imported nodes receive their own internal IDs. Insert an imported node before using `getObject()` to find its connected descendants:

```js
const clone = composition.cloneNode(true);
clone.x += 24;
clone.scaleX = 0.8;
doc.appendChild(clone);

const imported = destinationDocument.importNode(composition, true);
imported.x = 260;
destinationDocument.appendChild(imported);
const indexed = destinationDocument.getObject(imported.children[0]._id);
```

Mutating a clone or imported node does not mutate its source composition. Rendering either composition discovers its image, pattern and internally loaded video resources in the destination document, where those resources use that document's normal cache and readiness lifecycle.

### Targeted rendering

`canvas.redraw()` and `canvas.canvasDocument.redraw()` render the whole document. Passing a node renders that object and its descendants:

```js
canvas.redraw(composition);
canvas.canvasDocument.redraw(composition.children[1]);
```

An attached target keeps applicable ancestor transforms, clipping, opacity, and document-space coordinates. A detached target renders at its own local coordinates without ancestor state. Every redraw clears the surface and excludes unrelated graphical objects. Destination-dependent compositing can therefore differ when sibling pixels that contributed to a blend are excluded.

### Sequential PNG exports

Use one rendering surface and wait for each export before drawing the next target. The surface can be resized between outputs; set its native dimensions before the next redraw. A group with a background child provides an opaque backdrop. A group without one exports with transparent pixels around its drawing.

```js
const outputs = [
    { name: 'composition', node: composition, width: 480, height: 320 },
    { name: 'clone', node: clone, width: 400, height: 280 },
    { name: 'imported', node: imported, width: 360, height: 240 },
    { name: 'nested layers', node: imported.children[1], width: 480, height: 320 }
];

for (const output of outputs) {
    canvas.width = output.width;
    canvas.height = output.height;
    canvas.redraw(output.node);
    await canvas.canvasDocument.ready;

    const blob = await new Promise(resolve => {
        canvas.toBlob(resolve, 'image/png');
    });
    if (!blob) throw new Error(`PNG export failed: ${output.name}`);
    // Consume or display this Blob before the next redraw changes the surface.
}
```

Readiness waits for discovered resources to settle. Rendering can discover more resources, so render the intended target before awaiting readiness and encoding:

```js
canvas.redraw(node);
await canvas.canvasDocument.ready;
const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
```

Resource settlement preserves the applicable redraw target unless a newer redraw or mutation invalidation takes precedence. See [`demo/reusable-compositions.html`](demo/reusable-compositions.html) for a runnable readiness and sequential export workflow.

## Native video playback and frame redraw

An `image` or `video` node can use a native video directly or an internally loaded video URL. Video-node URL strings use `url:` explicitly; unprefixed video strings remain selectors:

```js
const scene = canvas.canvasDocument;
const externalNode = scene.createElement('video', {
    src: 'selector:#movie', width: 640, height: 360
});
const loadedNode = scene.createElement('video', {
    src: 'url:/media/clip.webm', width: 640, height: 360
});
scene.appendChild(externalNode);
scene.appendChild(loadedNode);
```

Canvas does not start playback. Once the internal video resource has become drawable, `loadedNode.source` is its native `HTMLVideoElement`; use its browser API directly. Nodes and patterns that share the same internal video resource can expose the same native video and therefore share its playback state.

```js
canvas.redraw(loadedNode);
await canvas.canvasDocument.ready;
const video = loadedNode.source;
video.loop = true;
video.muted = true;
video.playbackRate = 1;
await video.play();
console.log(video.currentTime, video.duration);

video.pause();
video.currentTime = 0.5;
await new Promise(resolve => video.addEventListener('seeked', resolve, { once: true }));
canvas.redraw();
```

Canvas does not schedule continuous redraw. Where supported, applications can use the native `requestVideoFrameCallback()` API and cancel the outstanding callback during cleanup:

```js
const video = loadedNode.source;
let callbackId = null;

function drawNextFrame() {
    if (video.paused || video.ended) return;
    callbackId = video.requestVideoFrameCallback(() => {
        callbackId = null;
        canvas.redraw();
        drawNextFrame();
    });
}

await video.play();
if (typeof video.requestVideoFrameCallback === 'function') drawNextFrame();

function stopVideoRendering() {
    if (callbackId !== null) video.cancelVideoFrameCallback?.(callbackId);
    callbackId = null;
    video.pause();
}
```

Use `canvas.redraw(videoNode)` to render only that node and its descendants. Targeted redraw clears the surface and excludes unrelated objects; use `canvas.redraw()` when the complete composition must remain visible.

### Optional CoCreate Elements integration

Canvas works without Elements. When Elements is present, its existing video frame event and control-target behavior can pass a native video reference to a DOM property. The application can then request a Canvas redraw through its existing event listener:

```html
<video id="movie" src="/media/clip.webm" muted playsinline controls
    video-on="frame"
    video-controls="frame-reference"
    video.$frame="$this.frame"></video>
<div id="frame-reference" hidden></div>
<canvas id="preview" width="640" height="360"
    canvas='{"objects":{"live":{"type":"video","src":"selector:#movie","width":640,"height":360}}}'></canvas>
```

```js
const preview = document.querySelector('#preview');
const reference = document.querySelector('#frame-reference');
const redrawFrame = ({ video }) => {
    if (reference.frame === video) preview.redraw();
};

CoCreate.on('frame', redrawFrame);
// On application cleanup:
CoCreate.off('frame', redrawFrame);
```

The declaration transfers the actual native element to `frame-reference.frame`; application code owns the redraw request and event-listener cleanup. `video-once="frame"` requests one frame event where the existing Elements video handler is loaded. Canvas itself adds no frame observer. The supported Elements example and the native callback example are also in [`demo/graphical-sources.html`](demo/graphical-sources.html).

### File selection and native source assignment

Canvas does not observe file inputs. An application can use the native `File` object directly and let Canvas manage the matching internal resource:

```html
<div id="image-reference" hidden></div>
<input type="file" accept="image/*"
    change-controls="image-reference"
    change.$selected="$this.files[0]">
```

```js
const imageNode = canvas.canvasDocument.getObject('uploaded-image');
const reference = document.querySelector('#image-reference');

async function useSelectedImage(file) {
    imageNode.setValue(file, 'src'); // Direct assignment with imageNode.src = file also works.
    canvas.redraw();
    await canvas.canvasDocument.ready;
    canvas.redraw();
    return imageNode.source; // native HTMLImageElement after it settles
}

document.querySelector('input[type=file]').addEventListener('change', () => {
    if (reference.selected) useSelectedImage(reference.selected);
});
```

Use the same pattern with `accept="video/*"` and a `video` node. After `await canvas.canvasDocument.ready`, `videoNode.source` is the native video resource; the application controls `play()`, `pause()`, seeking, and redraw. Replacing a selected File and assigning it again replaces the node's declared source. Canvas does not need the application to create an object URL. A `Blob` can be assigned in the same way. Direct JavaScript property assignment and `setValue()` preserve the native reference; `setAttribute('src', file)` performs DOM-style string conversion instead. File and Blob pattern declarations choose video loading when their MIME type begins with `video/`.

The Elements declaration transfers a runtime File reference to a DOM control target. Application code reads that property and calls the existing Canvas setter. The attempted CV03.8 expression that chained `$this` through `ownerDocument`, Canvas lookup, `setValue()`, and redraw did not produce the intended runtime result in that integration fixture. This is a limit of the demonstrated declarative path, not evidence of a general Evaluate defect. Use application code for the Canvas method call; no native-reference transport or new declarative operator is required.

### Dynamic patterns

Patterns are serializable paint descriptors with `src`, optional `repetition`, and optional six-number `transform`. The source can be a URL, explicit selector, supported native graphical object, File, or Blob. The same descriptor works in `fill` and `stroke`:

```js
const scene = canvas.canvasDocument;
const sourceCanvas = document.querySelector('#pattern-source');
const tile = scene.getObject('tile');

tile.fill = {
    type: 'pattern', src: sourceCanvas,
    repetition: 'repeat', transform: [1, 0, 0, 1, 2, 2]
};
tile.stroke = {
    type: 'pattern', src: sourceCanvas,
    repetition: 'repeat-x', transform: [1, 0, 0, 1, 4, 0]
};

sourceCanvas.getContext('2d').fillRect(0, 0, sourceCanvas.width, sourceCanvas.height);
canvas.redraw(); // recreate patterns from the current source pixels
```

The declaration forms include image URL strings such as `./assets/reusable-pattern.svg`, native image references such as `imageNode.source`, native video references such as `videoNode.source`, native Canvas references such as `sourceCanvas`, current DOM targets such as `selector:#pattern-source`, and File or Blob objects. A File or Blob with a `video/` MIME type uses the video pattern path; other MIME types use the image path. Native pattern compatibility still follows the browser's `createPattern()` support.

Native video patterns use the current available video frame when the application redraws. Canvas selector patterns resolve the current DOM target on a redraw. Canvas does not refresh a pattern automatically; request redraw after changing a native Canvas source or receiving a video frame. [`demo/graphical-sources.html`](demo/graphical-sources.html) samples the rendered pixel before and after changing a selector-backed Canvas pattern source.

### Cloning, import, and JSON

Shallow and deep `cloneNode()` preserve the existing detached-node behavior and renew Canvas object IDs. `importNode(node, deep)` copies a node into the destination document, preserves native source and nested pattern references in memory, renews IDs, and leaves the imported node detached until it is inserted. Ordinary serializable properties retain their existing copy isolation.

Native objects cannot be represented in JSON. `toJSON()` and `canvas.getValue()` omit direct native `src` references and omit native pattern `src` while retaining the serializable pattern descriptor fields. Canvas-generated object URLs are not written into JSON as replacements. Portable URL and selector strings remain serializable. Restore an application-held runtime source after reconstructing JSON:

```js
const portable = JSON.parse(JSON.stringify(canvas.getValue()));
canvas.render(portable);
const restoredImage = canvas.canvasDocument.getObject('uploaded-image');
restoredImage.setValue(selectedFile, 'src');
```

### Resource ownership and cleanup

Canvas owns resources it creates for URL, File, and Blob declarations, including its internally generated object URLs. Resources are cached by Canvas document and source/media type. Replacing a source or removing its node does not immediately evict a previously discovered resource. Call `CoCreate.canvas.destroy(canvas)` when permanently removing an initialized surface; this releases the document's internal resources and generated object URLs and removes Canvas-installed DOM listeners.

Direct native graphical objects and Blob URL strings supplied by the application remain application-owned. Canvas does not pause an externally supplied video, replace its source, close an external `ImageBitmap` or `VideoFrame`, or revoke an external Blob URL string. Applications should release those objects according to their own ownership rules.

### Native PNG and media stream APIs

For export, render the intended target, wait for internal resources, then use the native Canvas encoding method without an unrelated redraw in between:

```js
canvas.redraw(object); // omit `object` for the full composition
await canvas.canvasDocument.ready;
const png = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
```

Sequential exports can reuse one surface: redraw one target, await readiness, encode it, then start the next target. Native image encoding follows browser format support and origin-clean rules. Canvas does not provide video encoding or audio mixing.

The rendered native surface can also use the browser's `captureStream()` API:

```js
const stream = canvas.captureStream(30);
previewVideo.srcObject = stream;
await previewVideo.play();
// When finished:
stream.getTracks().forEach(track => track.stop());
previewVideo.pause();
previewVideo.srcObject = null;
```

Canvas provides composition and surface rendering. The browser remains responsible for media streams, playback, encoding, recording, and audio. The complete file, video-frame, pattern, export, and stream example is [`demo/graphical-sources.html`](demo/graphical-sources.html).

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
