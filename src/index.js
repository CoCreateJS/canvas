import { uuid } from "@cocreate/utils";

const types = new Map(), owners = new WeakMap(), instances = new WeakMap();
const blocked = new Set(["__proto__", "constructor", "prototype"]);
const copy = value => JSON.parse(JSON.stringify(value));
const own = (o, k) => Object.hasOwn(o, k);

export const CanvasObject = {
    get canvas() { return owners.get(this)?.canvas; },
    get parent() { return owners.get(this)?.parent; },
    render() { this.canvas?.render(); },
    remove() {
        const list = this.parent?.objects;
        const index = list?.indexOf(this) ?? -1;
        if (index >= 0) list.splice(index, 1);
    },
    clone() {
        const value = copy(this);
        function renew(o) {
            delete o._id;
            for (const child of o.objects || []) renew(child);
        }
        renew(value);
        return value;
    },
    move(index) {
        const list = this.parent?.objects;
        const from = list?.indexOf(this) ?? -1;
        if (from < 0) return;
        list.splice(from, 1);
        list.splice(Math.max(0, Math.min(index, list.length)), 0, this);
    },
    bringToFront() { this.move(this.parent.objects.length - 1); },
    sendToBack() { this.move(0); },
    mappings: Object.freeze({
        fill: "fillStyle", stroke: "strokeStyle", opacity: "globalAlpha",
        strokeWidth: "lineWidth", blend: "globalCompositeOperation"
    })
};

export function register(type, definition) {
    const prototype = Object.create(CanvasObject);
    Object.defineProperties(prototype, Object.getOwnPropertyDescriptors(definition));
    types.set(type, prototype);
    return prototype;
}

function paint(ctx, o) {
    if (o.fill !== null && (o.fill !== undefined || o.fillStyle !== undefined || o.stroke === undefined && o.strokeStyle === undefined)) ctx.fill();
    if (o.stroke != null || o.strokeStyle != null) ctx.stroke();
}

register("rectangle", {
    draw(ctx) {
        ctx.beginPath();
        ctx.rect(0, 0, this.width ?? 0, this.height ?? 0);
        paint(ctx, this);
    }
});
register("circle", {
    draw(ctx) {
        ctx.beginPath();
        ctx.arc(0, 0, this.radius ?? 0, 0, Math.PI * 2);
        paint(ctx, this);
    }
});
register("text", {
    draw(ctx) {
        const args = [String(this.text ?? ""), 0, 0];
        if (this.maxWidth != null) args.push(this.maxWidth);
        if (this.fill !== null) ctx.fillText(...args);
        if (this.stroke != null || this.strokeStyle != null) ctx.strokeText(...args);
    }
});
register("image", {
    draw(ctx, runtime) {
        if (!this.src) return;
        const image = runtime.image(this.src);
        if (!image.complete || !image.naturalWidth) return;
        const c = this.crop;
        const w = this.width ?? c?.width ?? image.naturalWidth;
        const h = this.height ?? c?.height ?? image.naturalHeight;
        if (c) ctx.drawImage(image, c.x ?? 0, c.y ?? 0,
            c.width ?? image.naturalWidth, c.height ?? image.naturalHeight, 0, 0, w, h);
        else ctx.drawImage(image, 0, 0, w, h);
    }
});
register("group", {
    draw(ctx, runtime) {
        for (const child of this.objects || []) runtime.draw(child);
    }
});

export function initElement(canvas, initial = {}) {
    if (instances.has(canvas)) return canvas;
    const context = initial.context ?? canvas.getAttribute("canvas-context") ?? "2d";
    if (context !== "2d") throw new Error("Unsupported context: " + context);
    const ctx = canvas.getContext(context);
    if (!ctx) throw new Error("Canvas context unavailable");
    const properties = new Set();
    for (let p = Object.getPrototypeOf(ctx); p && p !== Object.prototype; p = Object.getPrototypeOf(p))
        for (const key of Object.getOwnPropertyNames(p))
            if (Object.getOwnPropertyDescriptor(p, key)?.set) properties.add(key);

    let data, frame = null, generation = 0, index = new Map();
    const images = new Map();
    function schedule() {
        if (frame === null) frame = requestAnimationFrame(() => {
            frame = null;
            redraw();
        });
    }
    function reactive(input, version) {
        const proxies = new WeakMap(), raw = new WeakMap();
        function wrap(value) {
            if (!value || typeof value !== "object") return value;
            if (raw.has(value)) return value;
            if (proxies.has(value)) return proxies.get(value);
            const proxy = new Proxy(value, {
                get(target, key, receiver) {
                    const result = Reflect.get(target, key, receiver);
                    if (key === "canvas" || key === "parent" || key === "mappings") return result;
                    return wrap(result);
                },
                set(target, key, value) {
                    if (blocked.has(key)) throw new Error("Invalid property");
                    const before = target[key], after = raw.get(value) || value;
                    const ok = Reflect.set(target, key, after);
                    if (ok && !Object.is(before, after) && version === generation) schedule();
                    return ok;
                },
                deleteProperty(target, key) {
                    const exists = own(target, key);
                    const ok = Reflect.deleteProperty(target, key);
                    if (ok && exists && version === generation) schedule();
                    return ok;
                }
            });
            proxies.set(value, proxy);
            raw.set(proxy, value);
            return proxy;
        }
        return { data: wrap(input), raw };
    }
    let raw;
    function initialize() {
        const next = new Map(), entries = [], seen = new Set();
        function visit(parent) {
            if (!Array.isArray(parent.objects)) throw new TypeError("objects must be an array");
            for (const object of parent.objects) {
                if (!object || typeof object !== "object" || Array.isArray(object)) throw new TypeError("Invalid graphical object");
                if (seen.has(object)) throw new Error("Repeated graphical object");
                seen.add(object);
                const target = raw.get(object) || object;
                if (object._id != null) {
                    if (typeof object._id !== "string" || !object._id || next.has(object._id)) throw new Error("Invalid or duplicate object ID");
                    next.set(object._id, object);
                }
                entries.push({ object, target, parent });
                if (object.objects !== undefined) visit(object);
            }
        }
        visit(data);
        for (const {object, target, parent} of entries) {
            if (object._id == null) {
                let id;
                do { id = uuid(); } while (next.has(id));
                target._id = id;
                next.set(id, object);
            }
            Object.setPrototypeOf(target, types.get(object.type) || CanvasObject);
            owners.set(object, { canvas, parent });
        }
        for (const object of index.values()) if (!seen.has(object)) owners.delete(object);
        index = next;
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
        },
        draw(object) {
            const prototype = types.get(object.type);
            if (!prototype) return;
            ctx.save();
            try {
                const mappings = prototype.mappings || CanvasObject.mappings;
                for (const key of Object.keys(object)) {
                    const property = own(mappings, key) ? mappings[key] : own(CanvasObject.mappings, key) ? CanvasObject.mappings[key] : key;
                    if (!properties.has(property) || object[key] == null) continue;
                    if (property === "globalAlpha") ctx.globalAlpha *= object[key];
                    else ctx[property] = object[key];
                }
                ctx.translate(object.x ?? 0, object.y ?? 0);
                if (object.rotate) ctx.rotate(object.rotate * Math.PI / 180);
                ctx.scale(object.scaleX ?? 1, object.scaleY ?? 1);
                prototype.draw.call(object, ctx, runtime);
            } finally { ctx.restore(); }
        }
    };
    function redraw() {
        initialize();
        if (canvas.width !== data.width) canvas.width = data.width;
        if (canvas.height !== data.height) canvas.height = data.height;
        ctx.save();
        try {
            ctx.resetTransform();
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            for (const object of data.objects) runtime.draw(object);
        } finally { ctx.restore(); }
    }
    function load(value) {
        const next = copy(value);
        if (next.context && next.context !== context) throw new Error("Cannot change context");
        // Accept the earlier keyed prototype format on load.
        function normalize(o) {
            if (o.objects && !Array.isArray(o.objects)) o.objects = Object.entries(o.objects).map(([id, child]) => ({ _id: id, ...child }));
            for (const child of o.objects || []) normalize(child);
        }
        normalize(next);
        const previous = { data, raw, generation, index };
        const state = reactive({ context, width: canvas.width, height: canvas.height, objects: [], ...next }, generation + 1);
        generation++;
        data = state.data;
        raw = state.raw;
        try { initialize(); }
        catch (error) {
            ({ data, raw, generation, index } = previous);
            throw error;
        }
        schedule();
    }
    function render(value) {
        if (value !== undefined) load(value);
        else schedule();
    }
    Object.defineProperty(render, "data", { get: () => data });
    function pathKeys(path) {
        const keys = path.split(".");
        if (keys.some(k => !k || blocked.has(k))) throw new Error("Invalid path");
        return keys;
    }
    Object.defineProperties(canvas, {
        objects: { configurable: true, get: () => data.objects },
        canvasDocument: { configurable: true, get: () => data },
        render: { configurable: true, value: render },
        redraw: { configurable: true, value: redraw },
        getObject: { configurable: true, value: id => { initialize(); return index.get(id); } },
        add: { configurable: true, value: (object, parent = data) => {
            const value = copy(object);
            parent.objects.push(value);
            try { initialize(); } catch (error) { parent.objects.pop(); throw error; }
            return parent.objects.at(-1);
        }},
        getValue: { configurable: true, value: path => {
            initialize();
            let value = data;
            if (path) for (const key of pathKeys(path)) value = value?.[key];
            return value === undefined ? undefined : copy(value);
        }},
        setValue: { configurable: true, value: (value, path) => {
            if (!path) return load(value);
            const keys = pathKeys(path);
            if (keys[0] === "context") throw new Error("Cannot change context");
            let target = data;
            for (let i = 0; i < keys.length - 1; i++) {
                const key = keys[i];
                if (!own(target, key) || !target[key] || typeof target[key] !== "object") throw new Error("Unknown path");
                target = target[key];
            }
            target[keys.at(-1)] = copy(value);
        }}
    });
    const source = canvas.getAttribute("canvas");
    load(source ? JSON.parse(source) : Object.keys(initial).length ? initial :
        canvas.getAttribute("src") ? { objects: [{ type: "image", src: canvas.getAttribute("src") }] } : {});
    instances.set(canvas, runtime);
    return canvas;
}

export function init(root = document) {
    for (const canvas of root.querySelectorAll("canvas[canvas]")) initElement(canvas);
}
if (typeof document !== "undefined") {
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => init(), { once: true });
    else init();
}
export default { init, initElement, register, CanvasObject };
