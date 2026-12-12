# CoCreate Canvas

Declarative reactive graphical documents rendered with native Canvas 2D.

```html
<canvas canvas='{"width":800,"height":600,"objects":[{"type":"rectangle","id":"box","width":200,"height":100,"fill":"red"}]}'></canvas>
```

```js
const canvas = document.querySelector("canvas");
const scene = canvas.canvasDocument;
const box = scene.querySelector("#box");
box.fill = "blue";
scene.appendChild(box.cloneNode(true));
const data = canvas.getValue();
canvas.render(data);
```

The graphical document is separate from the native DOM. Use createElement, appendChild, insertBefore, remove, cloneNode, querySelector, querySelectorAll, getElementById, getObject, getBoundingClientRect, elementFromPoint and elementsFromPoint. Collections are snapshots; selectors support simple tag/id/class/attribute combinations. Nodes support typed reactive properties, getValue/setValue, CanvasEvent and CanvasMutationObserver. Register custom types with draw, localBounds and containsPoint hooks. Built-in types: rectangle, circle, text, image and group.

The package entry uses UUIDv7 from @cocreate/utils; the standalone engine has an injectable provider. canvas.render.data exposes the live scene; canvas.getValue() exports legacy objects arrays. Structural changes use node methods, not array mutation. destroy(canvas) removes integration listeners and scheduled rendering.

V12 integration candidate: actual dependency installation and production webpack build remain unverified because registry DNS is unavailable. Full CSS selectors, exact text/stroke hit testing, transformed CSS surfaces, image cache eviction and integration with Editor/Events/Position/Resize remain outstanding.
