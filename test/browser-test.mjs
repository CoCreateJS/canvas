import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

let chromium;
try {
  ({ chromium } = await import('playwright-core'));
} catch {
  ({ chromium } = await import('../../editor/node_modules/playwright-core/index.mjs'));
}

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const candidates = [
  process.env.CHROMIUM_PATH,
  '/home/ubuntu/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome',
  '/home/ubuntu/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome'
].filter(Boolean);
const executablePath = candidates.find(existsSync);
if (!executablePath) throw new Error('Set CHROMIUM_PATH to a Chromium executable');
const browser = await chromium.launch({ executablePath, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setContent(`<canvas id="surface" width="80" height="60"
    style="width:160px;height:120px;border:1px solid #aaa"
    canvas='{"width":80,"height":60,"objects":{"group":{"type":"group","objects":{"box":{"type":"rectangle","id":"box","width":20,"height":20,"fill":"red"}}}}}'></canvas>`);
  await page.addScriptTag({ path: resolve(root, 'dist/CoCreate-canvas.min.js') });
  const result = await page.evaluate(async () => {
    const assert = (value, message) => { if (!value) throw new Error(message); };
    const canvas = document.querySelector('#surface');
    const scene = canvas.canvasDocument;
    const box = canvas.getObject('box');
    assert(scene && box, 'declarative initialization and keyed children');
    assert(box.parentElement.type === 'group' && box.isConnected, 'hierarchy and connection');
    assert(scene.getObject(box._id) === box, 'indexed object lookup');
    const generated = scene.createElement('circle', { x: 50, y: 50, radius: 1 });
    scene.appendChild(generated);
    assert(typeof generated._id === 'string', 'UUIDv7 identity is a string');
    assert(generated._id.length === 32, 'compact UUIDv7 identity length');
    assert(/^[0-9a-f]{12}7[0-9a-f]{3}[89ab][0-9a-f]{15}$/.test(generated._id), 'compact UUIDv7 version and variant');
    assert(scene.getObject(generated._id) === generated, 'generated UUID indexed lookup');
    assert(scene.querySelector('#box') === box && scene.querySelectorAll('rectangle').length === 1, 'selectors');
    assert(box.cloneNode(true).parentNode === null, 'detached clone');
    assert(box.getBoundingClientRect().width === 40, 'geometry reflects the CSS-resized surface');
    canvas.redraw();
    assert(canvas.getContext('2d').getImageData(5, 5, 1, 1).data[0] === 255, 'native Canvas rendering');
    const transformed = scene.createElement('rectangle', { x: 40, y: 10, width: 10, height: 5, rotate: 90, scaleX: 2, fill: 'yellow' });
    scene.appendChild(transformed);
    canvas.redraw();
    assert(canvas.getContext('2d').getImageData(37, 15, 1, 1).data[0] === 255, 'transformed native rendering');
    scene.appendChild(scene.createElement('rectangle', { x: 60, y: 10, width: 10, height: 10, fill: 'lime', stroke: 'red', strokeWidth: 2 }));
    canvas.redraw();
    const interior = canvas.getContext('2d').getImageData(65, 15, 1, 1).data;
    const outline = canvas.getContext('2d').getImageData(60, 15, 1, 1).data;
    assert(interior[1] === 255 && outline[0] === 255, 'filled and stroked rectangle rendering');
    CoCreate.canvas.register('state-probe', { draw(context) { context.fill(); }, localBounds() { return [0, 0, 0, 0]; } });
    scene.appendChild(scene.createElement('rectangle', { x: 20, y: 40, width: 5, height: 5, fill: 'blue' }));
    scene.appendChild(scene.createElement('state-probe'));
    canvas.redraw();
    const pathPixel = canvas.getContext('2d').getImageData(22, 42, 1, 1).data;
    assert(pathPixel[0] === 0 && pathPixel[2] === 0, 'fast rectangle restores fill state and preserves the current path');
    const imageSource = document.createElement('canvas');
    imageSource.width = imageSource.height = 1;
    imageSource.getContext('2d').fillStyle = 'lime';
    imageSource.getContext('2d').fillRect(0, 0, 1, 1);
    scene.appendChild(scene.createElement('image', { src: imageSource.toDataURL(), x: 30, width: 4, height: 4 }));
    await new Promise(resolve => setTimeout(resolve, 50));
    canvas.redraw();
    assert(canvas.getContext('2d').getImageData(31, 1, 1, 1).data[1] === 255, 'native image rendering');

    const batches = [];
    const observer = new CoCreate.canvas.CanvasMutationObserver(records => batches.push(...records));
    observer.observe(scene, { subtree: true, attributes: true, childList: true });
    box.fill = 'blue';
    await Promise.resolve();
    assert(batches.some(record => record.attributeName === 'fill'), 'reactive property observer');
    canvas.redraw();
    assert(canvas.getContext('2d').getImageData(5, 5, 1, 1).data[2] === 255, 'reactive redraw');

    let pointerTarget;
    box.addEventListener('pointerdown', event => { pointerTarget = event.target; });
    const surfaceBounds = canvas.getBoundingClientRect();
    canvas.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: surfaceBounds.left + 5, clientY: surfaceBounds.top + 5 }));
    assert(pointerTarget === box, 'native pointer event bridge and hit testing');

    const value = canvas.getValue();
    assert(value.objects[0].objects[0].fill === 'blue', 'legacy serialization');
    canvas.render(value);
    assert(canvas.getObject('box') !== box && canvas.getValue().objects[0].objects[0].fill === 'blue', 'reconstruction');
    observer.disconnect();
    return 'PASS: initialization, UUIDv7, hierarchy, selectors, observers, events, geometry, rendering, serialization';
  });
  assert.equal(errors.length, 0, errors.join('\n'));
  console.log(result);

  const lifecycle = await page.evaluate(() => {
    const canvas = document.querySelector('#surface');
    const before = canvas.canvasDocument;
    const destroyed = CoCreate.canvas.destroy(canvas);
    const clean = destroyed && canvas.canvasDocument === undefined && CoCreate.canvas.destroy(canvas) === false;
    CoCreate.canvas.initElement(canvas);
    if (!clean || canvas.canvasDocument === before) return false;
    const bounds = canvas.getBoundingClientRect();
    let delivered = 0;
    for (let i = 0; i < 100; i++) {
      const target = canvas.canvasDocument.getObject('box');
      target.addEventListener('pointerdown', () => delivered++);
      canvas.dispatchEvent(new PointerEvent('pointerdown', {
        bubbles: true, clientX: bounds.left + 5, clientY: bounds.top + 5
      }));
      CoCreate.canvas.destroy(canvas);
      CoCreate.canvas.initElement(canvas);
    }
    const beforeFinalDispatch = delivered;
    CoCreate.canvas.destroy(canvas);
    canvas.dispatchEvent(new PointerEvent('pointerdown', {
      bubbles: true, clientX: bounds.left + 5, clientY: bounds.top + 5
    }));
    return delivered === 100 && delivered === beforeFinalDispatch;
  });
  assert.equal(lifecycle, true, 'destroy and reinitialize lifecycle');
  console.log('PASS: destroy and reinitialize lifecycle');
} finally {
  await browser.close();
}
