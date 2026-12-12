// Native Canvas scene engine. Document data is separate from runtime resources.
const renderers = new Map();
const instances = new WeakMap();
const blocked = new Set(["__proto__", "prototype", "constructor"]);
const copy = value => JSON.parse(JSON.stringify(value));

export function register(type, renderer) {
    renderers.set(type, renderer);
}

register("rectangle", (ctx, o) => {
    ctx.fillRect(o.x ?? 0, o.y ?? 0, o.width ?? 0, o.height ?? 0);
});
register("image", (ctx, o, runtime) => {
    if (!o.src) return;
    const image = runtime.image(o.src);
    if (!image.complete || !image.naturalWidth) return;
    const x = o.x ?? 0, y = o.y ?? 0;
    const width = o.width ?? image.naturalWidth;
    const height = o.height ?? image.naturalHeight;
    if (o.crop) {
        const c = o.crop;
        ctx.drawImage(image, c.x ?? 0, c.y ?? 0,
            c.width ?? image.naturalWidth, c.height ?? image.naturalHeight,
            x, y, width, height);
    } else ctx.drawImage(image, x, y, width, height);
});

export function initElement(canvas, initial = {}) {
    if (instances.has(canvas)) return canvas;
    const context = initial.context ?? canvas.getAttribute("canvas-context") ?? "2d";
    if (context !== "2d") throw new Error("Unsupported canvas context: " + context);
    const ctx = canvas.getContext(context);
    if (!ctx) throw new Error("Canvas context unavailable");
    let document = { context, width: canvas.width, height: canvas.height, objects: {} };
    let frame = null;
    const images = new Map();
    const proxies = new WeakMap();
    function schedule() {
        if (frame === null) frame = requestAnimationFrame(() => {
            frame = null;
            render();
        });
    }
    function reactive(value) {
        if (!value || typeof value !== "object") return value;
        if (proxies.has(value)) return proxies.get(value);
        const proxy = new Proxy(value, {
            get(target, key) { return reactive(Reflect.get(target, key)); },
            set(target, key, value) {
                if (blocked.has(key)) throw new Error("Invalid property");
                const result = Reflect.set(target, key, value);
                schedule();
                return result;
            },
            deleteProperty(target, key) {
                const result = Reflect.deleteProperty(target, key);
                schedule();
                return result;
            }
        });
        proxies.set(value, proxy);
        return proxy;
    }
    const runtime = {
        image(src) {
            if (!images.has(src)) {
                const image = new Image();
                image.onload = schedule;
                images.set(src, image);
                image.src = src;
            }
            return images.get(src);
        }
    };
    // Discover writable native context properties, not arbitrary methods.
    const properties = new Set();
    for (let proto = Object.getPrototypeOf(ctx); proto && proto !== Object.prototype; proto = Object.getPrototypeOf(proto)) {
        for (const key of Object.getOwnPropertyNames(proto)) {
            if (Object.getOwnPropertyDescriptor(proto, key)?.set) properties.add(key);
        }
    }
    function render() {
        if (canvas.width !== document.width) canvas.width = document.width;
        if (canvas.height !== document.height) canvas.height = document.height;
        ctx.save();
        try {
            ctx.resetTransform();
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            const objects = Object.values(document.objects);
            objects.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
            for (const object of objects) {
                const renderer = renderers.get(object.type);
                if (!renderer) continue;
                ctx.save();
                try {
                    for (const key of Object.keys(object)) {
                        if (properties.has(key)) ctx[key] = object[key];
                    }
                    renderer(ctx, object, runtime);
                } finally { ctx.restore(); }
            }
        } finally { ctx.restore(); }
    }
    function setDocument(value) {
        const next = copy(value);
        if (next.context && next.context !== context) throw new Error("Cannot change canvas context");
        document = { context, width: canvas.width, height: canvas.height, objects: {}, ...next };
        schedule();
    }
    Object.defineProperties(canvas, {
        objects: { configurable: true, get: () => reactive(document.objects) },
        canvasDocument: { configurable: true, get: () => reactive(document) },
        getValue: { configurable: true, value: (path) => {
            let value = document;
            if (path) for (const key of path.split(".")) {
                if (blocked.has(key)) throw new Error("Invalid property");
                value = value?.[key];
            }
            return value === undefined ? undefined : copy(value);
        }},
        setValue: { configurable: true, value: (value, path) => {
            if (!path) return setDocument(value);
            const keys = path.split(".");
            if (keys.some(key => !key || blocked.has(key))) throw new Error("Invalid property");
            if (keys[0] === "context") throw new Error("Cannot change canvas context");
            let target = reactive(document);
            for (let i = 0; i < keys.length - 1; i++) {
                const key = keys[i];
                if (!target[key] || typeof target[key] !== "object") target[key] = {};
                target = target[key];
            }
            target[keys.at(-1)] = copy(value);
        }},
        render: { configurable: true, value: render }
    });
    instances.set(canvas, runtime);
    const source = canvas.getAttribute("canvas");
    if (source) setDocument(JSON.parse(source));
    else if (Object.keys(initial).length) setDocument(initial);
    else if (canvas.getAttribute("src")) canvas.objects.image1 = { type: "image", src: canvas.getAttribute("src") };
    schedule();
    return canvas;
}

export function init(root = document) {
    for (const canvas of root.querySelectorAll("canvas[canvas]")) initElement(canvas);
}

if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => init(), { once: true });
    else init();
}
export default { init, initElement, register };
