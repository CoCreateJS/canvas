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
const executablePath = [
  process.env.CHROMIUM_PATH,
  '/home/ubuntu/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome',
  '/home/ubuntu/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome'
].filter(Boolean).find(existsSync);
if (!executablePath) throw new Error('Set CHROMIUM_PATH to a Chromium executable');

const svgData = source => `data:image/svg+xml;base64,${Buffer.from(source).toString('base64')}`;
const imageSrc = svgData('<svg xmlns="http://www.w3.org/2000/svg" width="2" height="2"><rect width="2" height="2" fill="#20c050"/></svg>');
const patternSrc = svgData('<svg xmlns="http://www.w3.org/2000/svg" width="2" height="2"><rect width="2" height="2" fill="#2040e0"/></svg>');
const importedImageSrc = svgData('<svg xmlns="http://www.w3.org/2000/svg" width="2" height="2"><title>imported image</title><rect width="2" height="2" fill="#20c050"/></svg>');
const importedPatternSrc = svgData('<svg xmlns="http://www.w3.org/2000/svg" width="2" height="2"><title>imported pattern</title><rect width="2" height="2" fill="#2040e0"/></svg>');

const declarativeData = {
  width: 64,
  height: 40,
  objects: {
    composition: {
      type: 'group', id: 'composition', x: 8, y: 5, scaleX: 1.1,
      clipPath: { fillRule: 'nonzero', commands: [['rect', 0, 0, 28, 18]] },
      objects: {
        background: { type: 'rectangle', id: 'background', width: 28, height: 18, fill: '#f1f3f6' },
        layers: {
          type: 'group', id: 'layers', x: 2, y: 2, scaleY: 0.9, opacity: 0.68,
          objects: {
            picture: { type: 'image', id: 'picture', src: imageSrc, width: 10, height: 10 },
            tile: {
              type: 'rectangle', id: 'tile', x: 10, width: 20, height: 14,
              fill: { type: 'pattern', src: patternSrc, repetition: 'repeat' }
            }
          }
        }
      }
    },
    unrelated: { type: 'circle', id: 'unrelated', x: 48, y: 6, radius: 4, fill: '#ef476f' }
  }
};

const browser = await chromium.launch({ executablePath, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setContent(`<canvas id="declarative" width="64" height="40" canvas='${JSON.stringify(declarativeData)}'></canvas>
    <canvas id="programmatic" width="64" height="40"></canvas><div id="delayed"></div>`);
  await page.addScriptTag({ path: resolve(root, 'dist/CoCreate-canvas.min.js') });

  const output = await page.evaluate(async ({ imageSrc, patternSrc, importedImageSrc, importedPatternSrc }) => {
    let checks = 0;
    const ok = (value, message) => {
      checks++;
      if (!value) throw new Error(message);
    };
    const pixel = (data, width, x, y) => Array.from(data.slice((y * width + x) * 4, (y * width + x) * 4 + 4));
    const decoded = async (canvas, target) => {
      canvas.redraw(target);
      await Promise.all([canvas.canvasDocument.ready, canvas.canvasDocument.ready]);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
      ok(blob && blob.type === 'image/png', 'native PNG encoding succeeds');
      const bitmap = await createImageBitmap(blob);
      const scratch = document.createElement('canvas');
      scratch.width = bitmap.width;
      scratch.height = bitmap.height;
      const context = scratch.getContext('2d');
      context.drawImage(bitmap, 0, 0);
      const result = { width: scratch.width, height: scratch.height, data: Array.from(context.getImageData(0, 0, scratch.width, scratch.height).data), bytes: blob.size };
      bitmap.close();
      return result;
    };
    const samePixels = (left, right) => left.width === right.width && left.height === right.height &&
      left.data.length === right.data.length && left.data.every((value, index) => value === right.data[index]);

    const declarativeCanvas = document.querySelector('#declarative');
    const declaredDoc = declarativeCanvas.canvasDocument;
    ok(declaredDoc && declaredDoc.getObject('composition'), 'declarative keyed composition initializes');
    ok(declaredDoc.getObject('picture')?.isConnected, 'declarative nested image is connected and indexed');

    const canvas = CoCreate.canvas.initElement(document.querySelector('#programmatic'), { width: 64, height: 40, objects: [] });
    const doc = canvas.canvasDocument;
    const build = (document, sources, prefix) => {
      const composition = document.createElement('group', {
        id: `${prefix}-composition`, x: 8, y: 5, scaleX: 1.1,
        clipPath: { fillRule: 'nonzero', commands: [['rect', 0, 0, 28, 18]] }
      });
      composition.appendChild(document.createElement('rectangle', {
        id: `${prefix}-background`, width: 28, height: 18, fill: '#f1f3f6'
      }));
      const layers = document.createElement('group', {
        id: `${prefix}-layers`, x: 2, y: 2, scaleY: 0.9, opacity: 0.68
      });
      layers.appendChild(document.createElement('image', {
        id: `${prefix}-picture`, src: sources.image, width: 10, height: 10
      }));
      layers.appendChild(document.createElement('rectangle', {
        id: `${prefix}-tile`, x: 10, width: 20, height: 14,
        fill: { type: 'pattern', src: sources.pattern, repetition: 'repeat' }
      }));
      composition.appendChild(layers);
      document.appendChild(composition);
      return { composition, layers };
    };
    const built = build(doc, { image: imageSrc, pattern: patternSrc }, 'programmatic');
    const marker = doc.createElement('circle', { id: 'programmatic-unrelated', x: 48, y: 6, radius: 4, fill: '#ef476f' });
    doc.appendChild(marker);
    ok(doc.getObject(built.composition._id) === built.composition && doc.getObject(built.layers.children[0]._id) === built.layers.children[0], 'programmatic descendants are indexed');

    const declaredPixels = await decoded(declarativeCanvas);
    const programmaticPixels = await decoded(canvas);
    ok(samePixels(declaredPixels, programmaticPixels), 'declarative and programmatic native PNG pixels match');
    const backgroundPixel = pixel(programmaticPixels.data, 64, 9, 6);
    const imagePixel = pixel(programmaticPixels.data, 64, 12, 9);
    const patternPixel = pixel(programmaticPixels.data, 64, 25, 9);
    const markerPixel = pixel(programmaticPixels.data, 64, 48, 6);
    const clippedPixel = pixel(programmaticPixels.data, 64, 40, 15);
    ok(backgroundPixel[0] === 241 && backgroundPixel[1] === 243 && backgroundPixel[2] === 246 && backgroundPixel[3] === 255, 'opaque background pixel matches its declared color');
    ok(imagePixel[1] > imagePixel[0] && imagePixel[3] === 255, 'transformed image contributes the expected green pixel');
    ok(patternPixel[2] > patternPixel[0] && patternPixel[3] === 255, 'pattern contributes the expected blue pixel');
    ok(markerPixel[0] > 220 && markerPixel[3] === 255, 'full-document render includes the unrelated marker');
    ok(clippedPixel[3] === 0, 'group clipping excludes pixels outside the clip bounds');

    const clone = built.composition.cloneNode(true);
    ok(!clone.isConnected && clone._id !== built.composition._id && doc.getObject(clone._id) === null, 'deep clone is detached with renewed identity');
    doc.appendChild(clone);
    ok(doc.getObject(clone._id) === clone && doc.getObject(clone.children[1].children[0]._id) === clone.children[1].children[0], 'inserted clone descendants are indexed');

    const libraryDoc = CoCreate.canvas.createDocument();
    const library = build(libraryDoc, { image: importedImageSrc, pattern: importedPatternSrc }, 'library');
    const imported = doc.importNode(library.composition, true);
    ok(!imported.isConnected && doc.getObject(imported._id) === null, 'imported composition stays detached before insertion');
    const importedId = imported._id;
    doc.appendChild(imported);
    ok(imported.isConnected && doc.getObject(importedId) === imported && doc.getObject(imported.children[1].children[0]._id) === imported.children[1].children[0], 'inserted imported descendants are indexed');
    const clonePixels = await decoded(canvas, clone);
    const importedPixels = await decoded(canvas, imported);
    const originalPixels = await decoded(canvas, built.composition);
    ok(samePixels(originalPixels, clonePixels) && samePixels(originalPixels, importedPixels), 'equivalent original, clone, and cross-document import decode to identical pixels');

    clone.x = 24;
    clone.children[1].opacity = 0.42;
    clone.children[1].children[1].fill = '#e03080';
    imported.x = 34;
    imported.scaleX = 0.72;
    imported.children[1].children[1].fill = '#118ab2';
    ok(built.composition.x === 8 && built.layers.opacity === 0.68 && built.layers.children[1].fill.type === 'pattern', 'clone and import mutations leave the source independent');
    const changedClone = await decoded(canvas, clone);
    ok(!samePixels(originalPixels, changedClone), 'independently modified clone renders independently');

    const targeted = await decoded(canvas, built.composition);
    ok(pixel(targeted.data, 64, 48, 6)[3] === 0, 'targeted group redraw clears and excludes unrelated siblings');
    ok(pixel(targeted.data, 64, 9, 6)[3] === 255, 'targeted group preserves its opaque background');
    const attachedNested = await decoded(canvas, built.layers);
    const attachedImagePixel = pixel(attachedNested.data, 64, 12, 9);
    ok(attachedImagePixel[3] >= 165 && attachedImagePixel[3] <= 180, 'attached nested target keeps ancestor transform and transparency');
    const detached = built.layers.cloneNode(true);
    detached.x = 4;
    detached.y = 4;
    const detachedPixels = await decoded(canvas, detached);
    const localPixel = pixel(detachedPixels.data, 64, 6, 6);
    ok(localPixel[3] >= 165 && localPixel[3] <= 180 && pixel(detachedPixels.data, 64, 0, 0)[3] === 0, 'detached nested target renders at local coordinates with transparent surroundings');

    const sequence = [
      { name: 'original group', node: built.composition, width: 64, height: 40 },
      { name: 'modified clone', node: clone, width: 48, height: 32 },
      { name: 'modified import', node: imported, width: 48, height: 32 },
      { name: 'attached nested group', node: built.layers, width: 64, height: 40 },
      { name: 'detached nested group', node: detached, width: 32, height: 24 },
      { name: 'single object', node: marker, width: 64, height: 40 }
    ];
    const exports = [];
    for (const item of sequence) {
      canvas.width = item.width;
      canvas.height = item.height;
      const image = await decoded(canvas, item.node);
      ok(image.width === item.width && image.height === item.height, `${item.name} export uses resized surface`);
      exports.push({ ...item, image });
    }
    ok(pixel(exports[0].image.data, 64, 48, 6)[3] === 0 && pixel(exports[0].image.data, 64, 40, 15)[3] === 0, 'group export clears unrelated marker and clipped area');
    ok(pixel(exports[3].image.data, 64, 0, 0)[3] === 0 && pixel(exports[3].image.data, 64, 12, 9)[3] > 0, 'nested group exports transparency without sibling background');
    ok(pixel(exports[5].image.data, 64, 0, 0)[3] === 0 && pixel(exports[5].image.data, 64, 48, 6)[0] > 220, 'single-object export clears previous output');

    imported.remove();
    ok(doc.getObject(importedId) === null, 'removing import unregisters its identity');
    const replacement = doc.createElement('group');
    const replacementRect = doc.createElement('rectangle', { width: 6, height: 6, fill: '#e02020' });
    replacement.appendChild(replacementRect);
    doc.appendChild(replacement);
    const replacementPng = await decoded(canvas, replacement);
    ok(doc.getObject(replacement._id) === replacement && pixel(replacementPng.data, 64, 2, 2)[0] === 224, 'destination document is reusable after removal');

    const failedCanvas = document.createElement('canvas');
    failedCanvas.width = failedCanvas.height = 8;
    document.querySelector('#delayed').appendChild(failedCanvas);
    const failedDocument = CoCreate.canvas.initElement(failedCanvas, { width: 8, height: 8, objects: [] }).canvasDocument;
    const failedTarget = failedDocument.createElement('image', { src: 'data:image/png;base64,not-valid', width: 8, height: 8 });
    failedDocument.redraw(failedTarget);
    await Promise.all([failedDocument.ready, failedDocument.ready]);
    ok(true, 'failed resource settles without rejecting concurrent readiness consumers');

    return { checks, dimensions: exports.map(({ name, width, height }) => ({ name, width, height })), pngBytes: exports.map(({ image }) => image.bytes) };
  }, { imageSrc, patternSrc, importedImageSrc, importedPatternSrc });
  assert.equal(errors.length, 0, errors.join('\n'));
  console.log(`PASS: ${output.checks} composition assertions; declarative/programmatic equivalence, clone/import, targeting, nested state, readiness, resizing, transparency, clipping, and document reuse`);
  console.log(JSON.stringify({ dimensions: output.dimensions, pngBytes: output.pngBytes }));

  const delayed = new Map();
  for (const name of ['target', 'full', 'mutation']) {
    let startedResolve;
    let releaseResolve;
    const started = new Promise(resolve => { startedResolve = resolve; });
    const gate = new Promise(resolve => { releaseResolve = resolve; });
    delayed.set(name, { started, start: startedResolve, gate, release: releaseResolve });
  }
  await page.route('**/cv16-*.svg', async route => {
    const name = new URL(route.request().url()).pathname.split('/').at(-1).replace(/^cv16-/, '').replace(/\.svg$/, '');
    const item = delayed.get(name);
    if (!item) throw new Error(`Unexpected gated resource ${name}`);
    item.start();
    await item.gate;
    await route.fulfill({
      status: 200,
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"><rect width="1" height="1" fill="#ee3344"/></svg>'
    });
  });

  for (const name of ['target', 'full', 'mutation']) {
    await page.evaluate(name => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 20;
      document.querySelector('#delayed').appendChild(canvas);
      CoCreate.canvas.initElement(canvas, { width: 20, height: 20, objects: [] });
      const doc = canvas.canvasDocument;
      const background = name === 'full' || name === 'mutation'
        ? doc.createElement('rectangle', { width: 12, height: 12, fill: name === 'full' ? '#00cc44' : 'red' })
        : null;
      if (background) doc.appendChild(background);
      const target = doc.createElement('image', { src: `http://127.0.0.1/cv16-${name}.svg`, width: 12, height: 12 });
      doc.redraw(target);
      window[`cv16-${name}`] = { canvas, doc, background, ready: Promise.all([doc.ready, doc.ready]) };
    }, name);
    await delayed.get(name).started;
    await page.evaluate(async name => {
      const state = window[`cv16-${name}`];
      if (name === 'target') {
        state.newer = state.doc.createElement('rectangle', { width: 12, height: 12, fill: 'blue' });
        state.doc.redraw(state.newer);
      } else if (name === 'full') {
        state.doc.redraw();
      } else {
        state.background.fill = 'blue';
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      }
    }, name);
    delayed.get(name).release();
    await page.evaluate(async name => {
      await window[`cv16-${name}`].ready;
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    }, name);
  }
  const precedence = await page.evaluate(() => Object.fromEntries(['target', 'full', 'mutation'].map(name => {
    const state = window[`cv16-${name}`];
    const pixel = Array.from(state.canvas.getContext('2d').getImageData(2, 2, 1, 1).data);
    return [name, pixel];
  })));
  assert.deepEqual(precedence.target, [0, 0, 255, 255], 'newer target wins over pending target');
  assert.deepEqual(precedence.full, [0, 204, 68, 255], 'newer full redraw wins over pending target');
  assert.deepEqual(precedence.mutation, [0, 0, 255, 255], 'mutation invalidation wins over pending target');
  console.log('PASS: pending resource settlement preserves newer target, full redraw, and mutation precedence');

  let accessorStarted;
  let releaseAccessor;
  const accessorRequestStarted = new Promise(resolve => { accessorStarted = resolve; });
  const accessorGate = new Promise(resolve => { releaseAccessor = resolve; });
  await page.route('**/cv37-accessor.svg', async route => {
    accessorStarted();
    await accessorGate;
    await route.fulfill({
      status: 200,
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"><rect width="1" height="1" fill="#35aacc"/></svg>'
    });
  });
  await page.evaluate(() => {
    const surface = document.createElement('canvas');
    surface.width = surface.height = 8;
    document.querySelector('#delayed').appendChild(surface);
    const doc = CoCreate.canvas.initElement(surface, { width: 8, height: 8, objects: [] }).canvasDocument;
    const image = doc.createElement('image', { src: 'http://127.0.0.1/cv37-accessor.svg', width: 8, height: 8 });
    doc.appendChild(image);
    const source = image.source;
    let settled = false;
    const readiness = Promise.all([doc.ready, doc.ready]).then(() => { settled = true; });
    window.__cv37Accessor = { image, source, readiness, isPending: () => !settled };
  });
  await accessorRequestStarted;
  const accessorPendingAndStable = await page.evaluate(() => {
    const state = window.__cv37Accessor;
    return state.isPending() && state.source === state.image.source && state.source?.tagName === 'IMG';
  });
  assert.equal(accessorPendingAndStable, true, 'source accessor keeps the same pending native resource and document readiness pending');
  releaseAccessor();
  const accessorSettled = await page.evaluate(async () => {
    await window.__cv37Accessor.readiness;
    return !window.__cv37Accessor.isPending();
  });
  assert.equal(accessorSettled, true, 'resources discovered through source participate in concurrent document readiness');

  const ownership = await page.evaluate(async () => {
    const headless = CoCreate.canvas.createDocument();
    await headless.ready;
    const emptySurface = document.createElement('canvas');
    const empty = CoCreate.canvas.createDocument(emptySurface);
    await Promise.all([empty.ready, empty.ready]);
    const surface = document.createElement('canvas');
    const external = document.createElement('video');
    surface.width = surface.height = 4;
    const doc = CoCreate.canvas.createDocument(surface);
    const node = doc.createElement('video', { src: external, width: 4, height: 4 });
    doc.appendChild(node);
    doc.redraw();
    await doc.ready;
    return { headless: !!headless, empty: !!empty, externalIdentity: node.source === external };
  });
  assert.deepEqual(ownership, { headless: true, empty: true, externalIdentity: true }, 'headless, empty and externally owned sources do not block readiness');

  let destructionStarted;
  let releaseDestruction;
  const destructionRequestStarted = new Promise(resolve => { destructionStarted = resolve; });
  const destructionGate = new Promise(resolve => { releaseDestruction = resolve; });
  await page.route('**/cv37-destroy.svg', async route => {
    destructionStarted();
    await destructionGate;
    await route.fulfill({
      status: 200,
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"><rect width="1" height="1" fill="#ff0088"/></svg>'
    });
  });
  await page.evaluate(() => {
    const surface = document.createElement('canvas');
    surface.width = surface.height = 8;
    document.querySelector('#delayed').appendChild(surface);
    const doc = CoCreate.canvas.initElement(surface, { width: 8, height: 8, objects: [] }).canvasDocument;
    const image = doc.createElement('image', { src: 'http://127.0.0.1/cv37-destroy.svg', width: 8, height: 8 });
    doc.appendChild(image);
    doc.redraw(image);
    window.__cv37Destroyed = { surface, doc, image, ready: doc.ready };
  });
  await destructionRequestStarted;
  const destroyedReady = await page.evaluate(async () => {
    const state = window.__cv37Destroyed;
    state.doc.destroy();
    await state.ready;
    return state.image.source === null;
  });
  assert.equal(destroyedReady, true, 'destroy settles pending readiness and removes the internally managed source');
  releaseDestruction();
  await page.waitForTimeout(50);
  const staleCallbackWasInert = await page.evaluate(() => {
    const state = window.__cv37Destroyed;
    const pixel = state.surface.getContext('2d').getImageData(1, 1, 1, 1).data;
    return pixel[3] === 0;
  });
  assert.equal(staleCallbackWasInert, true, 'late image response cannot recreate a destroyed rendering target');
  console.log('PASS: accessor and external-source readiness, pending destruction, and stale completion safety');
} finally {
  await browser.close();
}
