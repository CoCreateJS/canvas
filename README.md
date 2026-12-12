# CoCreate Canvas

A lightweight, declarative JavaScript graphics engine built on native HTML Canvas. Serializable documents become reactive graphical objects with reusable, extensible prototypes.

## Development

This package is under active development. Build locally with `npm install` and `npm run build`, then serve the repository over HTTP and open `demo/index.html`. The browser bundle exposes `CoCreate.canvas`. The intended package name is `@cocreate/canvas`; publication is not part of this change.

## Usage

```html
<canvas id="designer" canvas width="800" height="600"></canvas>
<script src="../dist/CoCreate-canvas.min.js"></script>
<script>
const canvas = CoCreate.canvas.initElement(document.querySelector("#designer"));
const object = canvas.add({
    type: "rectangle", x: 100, y: 100,
    width: 200, height: 150, fill: "red"
});
object.x = 250;
object.opacity = 0.8;
</script>
```

The `canvas` attribute enables initialization and optionally contains a JSON document. `canvas-context="2d"` selects the currently supported context.

## Document model

```json
{
    "context": "2d",
    "width": 800,
    "height": 600,
    "objects": [
        { "_id": "example", "type": "rectangle", "x": 100, "y": 100, "width": 200, "height": 150, "fill": "red" }
    ]
}
```

Objects are drawn in array order. Missing IDs are generated using CoCreate Utils; existing IDs are preserved. Groups contain nested objects. Runtime references and inherited methods are not serialized.

Supported types: rectangle, circle, text, image and group. Images accept src, width, height and an optional crop object with x, y, width and height. Transformations include x, y, rotate (degrees), scaleX and scaleY. Native writable context properties are supported alongside fill, stroke, opacity, strokeWidth and blend aliases.

## API

- `canvas.render(data)`: load a document and schedule rendering.
- `canvas.render.data`, `canvas.objects`, `canvas.canvasDocument`: live data.
- `canvas.add(object)`: add and initialize an object.
- `canvas.getObject(id)`: retrieve an object by ID.
- `canvas.getValue(path?)`, `canvas.setValue(value, path?)`: serialize or update using dot notation.
- `canvas.redraw()`: render immediately.
- Object methods: remove, clone, render, move, bringToFront, sendToBack.
- Object references: canvas and parent.

## Extension

```js
CoCreate.canvas.register("triangle", {
    draw(ctx) {
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(this.width, 0);
        ctx.lineTo(this.width / 2, this.height);
        ctx.closePath();
        ctx.fill();
    }
});
```

Types inherit shared CanvasObject functionality. Unknown types are retained but not drawn. Evaluate and other modules can interact with live objects externally; they are not required dependencies.

## Status

Experimental 2D engine. Browser integration, selection, hit testing, collaboration and broader rendering contexts remain development work.

## License

AGPL-3.0.
