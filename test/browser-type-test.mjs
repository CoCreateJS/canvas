import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

let chromium;
try { ({ chromium } = await import('playwright-core')); }
catch { ({ chromium } = await import('../../editor/node_modules/playwright-core/index.mjs')); }
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const executablePath = process.env.CHROMIUM_PATH || [
  '/home/ubuntu/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome',
  '/home/ubuntu/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome'
].find(existsSync);
if (!executablePath) throw new Error('Set CHROMIUM_PATH to a Chromium executable');
const browser = await chromium.launch({ executablePath, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
try {
  const page = await browser.newPage();
  page.on('pageerror', error => { throw error; });
  await page.route('http://canvas.test/**', route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/page') return route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: '<base href="http://canvas.test/assets/"><canvas id="surface" width="180" height="100" style="position:absolute;left:0;top:0"></canvas>'
    });
    return route.fulfill({
      status: 200,
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="#20c050"/></svg>'
    });
  });
  await page.goto('http://canvas.test/page');
  await page.addScriptTag({ path: resolve(root, 'dist/CoCreate-canvas.min.js') });
  const result = await page.evaluate(async () => {
    const fail = message => { throw new Error(message); };
    const ok = (value, message) => { if (!value) fail(message); };
    const canvas = document.querySelector('#surface');
    const scene = CoCreate.canvas.createDocument(canvas);
    const add = (type, data) => { const node = scene.createElement(type, data); scene.appendChild(node); return node; };
    const cases = [
      ['rectangle', { id: 'rectangle', x: 5, y: 5, width: 12, height: 12, fill: '#e02020' }, [11, 11], [224, 32, 32]],
      ['circle', { id: 'circle', x: 30, y: 15, radius: 8, fill: '#20c040' }, [30, 15], [32, 192, 64]],
      ['ellipse', { id: 'ellipse', x: 58, y: 0, centerX: 0, centerY: 15, radiusX: 12, radiusY: 7, rotation: .2, fill: '#2040e0' }, [58, 15], [32, 64, 224]],
      ['line', { id: 'line', x1: 82, y1: 8, x2: 104, y2: 22, stroke: '#a020a0', strokeWidth: 5, lineCap: 'round' }, [93, 15], [160, 32, 160]],
      ['polyline', { id: 'polyline', points: [[5, 35], [25, 35], [20, 53]], stroke: '#101010', strokeWidth: 4, lineJoin: 'round' }, [15, 35], [16, 16, 16]],
      ['polygon', { id: 'polygon', x: 34, y: 0, points: [[0, 35], [22, 35], [11, 55]], fill: '#f09010', stroke: '#202020', strokeWidth: 2 }, [45, 40], [240, 144, 16]],
      ['path', { id: 'path', x: 65, y: 0, commands: [['moveTo', 0, 35], ['lineTo', 22, 35], ['lineTo', 11, 56], ['closePath']], fill: { type: 'linear-gradient', x0: 0, y0: 0, x1: 22, y1: 0, stops: [[0, '#ff0000'], [1, '#0000ff']] }, fillRule: 'nonzero' }, [76, 40], null],
      ['text', { id: 'text', x: 98, y: 68, text: 'T', font: '20px sans-serif', fill: '#101010', textBaseline: 'alphabetic' }, null, null],
      ['image', { id: 'image', x: 128, y: 5, width: 12, height: 12, src: '', crop: { x: 0, y: 0, width: 1, height: 2 } }, [134, 11], [224, 32, 32]],
      ['rectangle', { id: 'pattern', x: 146, y: 5, width: 14, height: 14, fill: { type: 'pattern', src: '', repetition: 'repeat', transform: [1, 0, 0, 1, 0, 0] } }, [151, 10], [32, 192, 64]]
    ];
    const source = document.createElement('canvas');
    source.width = source.height = 2;
    source.getContext('2d').fillStyle = '#20c040';
    source.getContext('2d').fillRect(0, 0, 2, 2);
    source.getContext('2d').fillStyle = '#e02020';
    source.getContext('2d').fillRect(0, 0, 1, 2);
    const dataUrl = source.toDataURL();
    const patternSource = document.createElement('canvas');
    patternSource.width = patternSource.height = 2;
    patternSource.getContext('2d').fillStyle = '#20c040';
    patternSource.getContext('2d').fillRect(0, 0, 2, 2);
    const patternUrl = patternSource.toDataURL();
    for (const [, data] of cases) { if (data.src === '') data.src = dataUrl; if (data.fill?.type === 'pattern') data.fill.src = patternUrl; }
    const nodes = cases.map(([type, data]) => add(type, data));
    const group = add('group', { id: 'group', x: 2, y: 2, rotate: 0, scaleX: 1.2 });
    const grouped = scene.createElement('rectangle', { id: 'group-child', x: 130, y: 78, width: 10, height: 10, fill: '#00d0d0' });
    group.appendChild(grouped);
    const clippedGroup = add('group', { id: 'clipped-group', y: 90, clipPath: { fillRule: 'nonzero', commands: [['rect', 0, 0, 8, 8]] } });
    const clippedChild = scene.createElement('rectangle', { id: 'clipped-child', x: 0, y: 0, width: 20, height: 8, fill: '#d020d0' });
    clippedGroup.appendChild(clippedChild);
    const alphaRect = add('rectangle', { id: 'alpha', x: 5, y: 74, width: 10, height: 10, fill: '#ff0000', opacity: .5 });
    const dashed = add('path', { id: 'dashed', x: 25, y: 74, commands: [['moveTo', 0, 5], ['lineTo', 20, 5]], fill: null, stroke: '#111', strokeWidth: 2, lineDash: [4, 4], lineDashOffset: 0 });
    const radial = add('rectangle', { id: 'radial', x: 55, y: 74, width: 12, height: 12, fill: { type: 'radial-gradient', x0: 6, y0: 6, r0: 0, x1: 6, y1: 6, r1: 6, stops: [[0, '#ff0000'], [1, '#0000ff']] } });
    const conic = add('rectangle', { id: 'conic', x: 72, y: 74, width: 12, height: 12, fill: { type: 'conic-gradient', x: 6, y: 6, angle: 0, stops: [[0, '#ff0000'], [.5, '#0000ff'], [1, '#ff0000']] }, blend: 'source-over' });
    const evenodd = add('path', { id: 'evenodd', x: 90, y: 74, fill: '#fff', fillRule: 'evenodd', commands: [['rect', 0, 0, 12, 12], ['rect', 3, 3, 6, 6]] });
    const strokeRect = add('rectangle', { id: 'stroke-rect', x: 25, y: 88, width: 14, height: 10, fill: null, stroke: '#2080e0', strokeWidth: 2 });
    const commandPath = add('path', { id: 'path-commands', x: 110, y: 45, fill: null, stroke: '#111', strokeWidth: 1, commands: [
      ['moveTo', 0, 0], ['lineTo', 28, 0], ['moveTo', 0, 5], ['quadraticCurveTo', 14, 0, 28, 5],
      ['moveTo', 0, 10], ['bezierCurveTo', 8, 5, 20, 15, 28, 10], ['moveTo', 1, 20], ['arcTo', 15, 20, 15, 30, 5],
      ['rect', 20, 15, 8, 8], ['roundRect', 30, 15, 8, 8, 2], ['arc', 10, 40, 4, 0, Math.PI], ['ellipse', 22, 40, 6, 3, 0, 0, Math.PI * 2]
    ] });
    await new Promise(resolve => setTimeout(resolve, 80));
    scene.redraw();
    const ctx = canvas.getContext('2d');
    const pixel = (x, y) => [...ctx.getImageData(x, y, 1, 1).data].slice(0, 3);
    for (let i = 0; i < cases.length; i++) {
      const [type, , hit, expected] = cases[i], node = nodes[i];
      ok(Object.getPrototypeOf(Object.getPrototypeOf(node)) === CoCreate.canvas.CanvasObject, `${type} inherits shared CanvasObject prototype`);
      ok(typeof node.draw === 'function' && typeof node.localBounds === 'function', `${type} shared drawing and geometry API`);
      const bounds = node.getBoundingClientRect();
      ok(Number.isFinite(bounds.left + bounds.top + bounds.width + bounds.height) && bounds.width > 0 && bounds.height > 0, `${type} bounds`);
      if (hit) ok(scene.elementFromPoint(...hit) === node, `${type} precise hit testing`);
      if (expected) {
        const actual = pixel(...hit);
        ok(actual.every((value, channel) => Math.abs(value - expected[channel]) < 8), `${type}#${node.id} visual pixel ${actual}; alpha=${ctx.getImageData(...hit, 1, 1).data[3]}; fill=${JSON.stringify(node.fill)}`);
      }
      const left = bounds.left;
      const oldX = node.x;
      node.x = (Number(node.x) || 0) + 3;
      const shiftedLeft = node.getBoundingClientRect().left;
      ok(Math.abs(shiftedLeft - left - 3) < 1, `${type} transform updates bounds (${left} -> ${shiftedLeft})`);
      if (oldX === undefined) delete node.x;
      else node.x = oldX;
    }
    const pathLeft = pixel(73, 38), pathRight = pixel(79, 38);
    ok(pathLeft[0] > pathLeft[2] && pathRight[2] > pathRight[0], 'serializable gradient paint renders across a path');
    const textRect = nodes.find(node => node.type === 'text').getBoundingClientRect();
    let glyph = false;
    for (let y = 48; y < 69; y++) for (let x = 98; x < 118; x++) if (pixel(x, y).some(value => value < 80)) glyph = true;
    ok(glyph && scene.elementFromPoint(textRect.left + textRect.width / 2, textRect.top + textRect.height / 2)?.id === 'text', 'text visual rendering and geometry hit');
    ok(scene.elementFromPoint(164, 86) === grouped, 'group transform and child hit testing');
    ok(pixel(164, 86)[1] > 180, 'group child renders under transformed parent');
    ok(scene.elementFromPoint(4, 94) === clippedChild && scene.elementFromPoint(12, 94) !== clippedChild, `serializable group clip constrains hit testing (${scene.elementFromPoint(4,94)?.id} / ${scene.elementFromPoint(12,94)?.id})`);
    ok(pixel(4, 94)[0] > 150 && pixel(4, 94)[2] > 150 && ctx.getImageData(12, 94, 1, 1).data[3] === 0, 'serializable group clip constrains rendering');
    ok(pixel(132, 10)[0] > 200 && pixel(132, 10)[1] < 80 && pixel(151, 10)[1] > 150, 'native cropped image and serialized pattern rendering');
    ok(ctx.getImageData(10, 79, 1, 1).data[3] >= 126 && ctx.getImageData(10, 79, 1, 1).data[3] <= 129, 'shared opacity property');
    ok(ctx.getImageData(26, 79, 1, 1).data[3] > 0 && ctx.getImageData(32, 79, 1, 1).data[3] === 0, 'shared line dash properties');
    ok(pixel(61, 80)[0] > pixel(61, 80)[2] && pixel(65, 80)[2] > pixel(65, 80)[0], 'radial gradient descriptor renders');
    ok(pixel(78, 80).some(value => value > 0), 'conic gradient descriptor renders');
    ok(ctx.getImageData(91, 75, 1, 1).data[3] === 255 && ctx.getImageData(96, 80, 1, 1).data[3] === 0, 'evenodd path fill rule renders a hole');
    ok(scene.elementFromPoint(91, 75) === evenodd && scene.elementFromPoint(96, 80) !== evenodd, 'evenodd fill rule participates in hit testing');
    ok(scene.elementFromPoint(25, 93) === strokeRect && scene.elementFromPoint(32, 93) !== strokeRect, 'stroked rectangle hits its stroke only');
    const beforeTransform = nodes[0].getBoundingClientRect();
    nodes[0].scaleX = 2;
    ok(nodes[0].getBoundingClientRect().width > beforeTransform.width, 'scale transform changes geometry');
    nodes[0].scaleX = 1;

    const changes = [
      n => n.width++, n => n.radius++, n => n.radiusX++, n => n.x2++, n => n.points[1][0]++,
      n => n.points[1][0]++, n => n.commands[1][1]++, n => n.text += '!', n => n.crop.width++,
      n => n.fill.repetition = 'repeat-x'
    ];
    const observer = new CoCreate.canvas.CanvasMutationObserver(() => {});
    observer.observe(scene, { subtree: true, attributes: true });
    for (let i = 0; i < nodes.length; i++) changes[i](nodes[i]);
    nodes[6].fill.stops[0][1] = '#00ff00';
    nodes[9].fill.transform[4]++;
    group.x++;
    const records = observer.takeRecords();
    ok(records.length === nodes.length + 3, `all graphical types and groups report reactive mutations (${records.length})`);
    ok(records.some(record => record.path?.join('.') === 'points.1.0'), 'nested point data mutation is observable');
    ok(records.some(record => record.path?.join('.') === 'crop.width'), 'nested image crop mutation is observable');
    ok(records.some(record => record.path?.join('.') === 'fill.stops.0.1'), 'nested gradient stop mutation is observable');
    ok(records.some(record => record.path?.join('.') === 'fill.transform.4'), 'nested pattern transform mutation is observable');
    observer.disconnect();
    const saved = scene.toJSON(), restored = CoCreate.canvas.createDocument();
    restored.load(saved);
    const canonical = value => JSON.stringify(value, (key, entry) => entry && typeof entry === 'object' && !Array.isArray(entry) ? Object.fromEntries(Object.keys(entry).sort().map(k => [k, entry[k]])) : entry);
    ok(canonical(restored.toJSON()) === canonical(saved), 'all native types, clipping, path and paint values round-trip');
    ok(restored.querySelector('#path-commands').commands.length === commandPath.commands.length, 'all Canvas path commands serialize');
    ok(restored.querySelector('#group-child').parentElement.id === 'group', 'hierarchy reconstructs');
    // Native video frames without external media or codec fixtures.
    const frame = document.createElement('iframe');
    document.body.appendChild(frame);
    const doc = frame.contentDocument;
    const surface = doc.createElement('canvas');
    surface.width = 64;
    surface.height = 48;
    doc.body.appendChild(surface);
    const videoScene = CoCreate.canvas.createDocument(surface);
    const patternSupport = Object.create(null);
    const videoNode = videoScene.createElement('video', {
      id: 'movie', src: '#movie-source', x: 4, y: 5, width: 24, height: 20
    });
    videoScene.appendChild(videoNode);
    const videoPixel = () => [...surface.getContext('2d').getImageData(10, 10, 1, 1).data];
    const blank = message => { videoScene.redraw(); ok(videoPixel()[3] === 0, message); };
    const streams = [];
    const videos = [];
    async function makeVideo(color) {
      const source = doc.createElement('canvas');
      source.width = source.height = 32;
      const context = source.getContext('2d');
      context.fillStyle = color;
      context.fillRect(0, 0, 32, 32);
      const stream = source.captureStream(15);
      streams.push(stream);
      const video = doc.createElement('video');
      videos.push(video);
      video.id = 'movie-source';
      video.muted = true;
      video.playsInline = true;
      video.__sourceCanvas = source;
      doc.body.appendChild(video);
      video.srcObject = stream;
      const frameReady = new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Video frame timeout')), 5000);
        video.requestVideoFrameCallback(() => { clearTimeout(timer); resolve(); });
      });
      await Promise.all([video.play(), frameReady]);
      video.pause();
      return video;
    }
    try {
      blank('missing video source draws nothing');
      const unready = doc.createElement('video');
      unready.id = 'movie-source';
      doc.body.appendChild(unready);
      blank('unready video draws nothing');
      unready.remove();
      const wrong = doc.createElement('div');
      wrong.id = 'movie-source';
      doc.body.appendChild(wrong);
      blank('non-video source draws nothing');
      wrong.remove();
      const first = await makeVideo('#ff0000');
      videoScene.redraw();
      ok(videoPixel()[0] > 200 && videoPixel()[1] < 40, 'native video frame renders in surface owner document');
      const bounds = videoNode.getBoundingClientRect();
      ok(Math.abs(bounds.width - 24) < 1 && Math.abs(bounds.height - 20) < 1, 'video geometry');
      ok(videoScene.elementFromPoint(bounds.left + 6, bounds.top + 5) === videoNode, 'video bounds hit test');
      const intrinsicVideo = videoScene.createElement('video', { src: '#movie-source', x: 0, y: 28 });
      videoScene.appendChild(intrinsicVideo);
      const intrinsicBounds = intrinsicVideo.getBoundingClientRect();
      const surfaceBounds = surface.getBoundingClientRect();
      ok(Math.abs(intrinsicBounds.width - first.videoWidth * surfaceBounds.width / surface.width) < 1 && Math.abs(intrinsicBounds.height - first.videoHeight * surfaceBounds.height / surface.height) < 1, 'video intrinsic dimensions provide default bounds');
      const croppedVideo = videoScene.createElement('video', { src: '#movie-source', x: 36, y: 5, crop: { x: 0, y: 0, width: 12, height: 10 } });
      videoScene.appendChild(croppedVideo);
      videoScene.redraw();
      const croppedBounds = croppedVideo.getBoundingClientRect();
      ok(croppedBounds.width === 12 && croppedBounds.height === 10, 'video crop dimensions provide intrinsic drawing bounds');
      ok(videoScene.elementFromPoint(croppedBounds.left + 4, croppedBounds.top + 4) === croppedVideo, 'cropped video bounds participate in hit testing');
      ok(videoPixel()[0] > 200 && videoPixel()[1] < 40, 'video crop uses the shared native drawing path');
      const nativeCanvas = doc.createElement('canvas');
      nativeCanvas.id = 'canvas-source';
      nativeCanvas.width = 8;
      nativeCanvas.height = 6;
      nativeCanvas.getContext('2d').fillStyle = '#20d0e0';
      nativeCanvas.getContext('2d').fillRect(0, 0, 8, 6);
      doc.body.appendChild(nativeCanvas);
      const nativeImage = doc.createElement('img');
      nativeImage.id = 'image-source';
      nativeImage.src = nativeCanvas.toDataURL();
      doc.body.appendChild(nativeImage);
      await nativeImage.decode();
      const selectedCanvas = videoScene.createElement('image', { src: 'selector:#canvas-source', x: 36, y: 22 });
      const selectedImage = videoScene.createElement('image', { src: 'selector:#image-source', x: 48, y: 22 });
      videoScene.appendChild(selectedCanvas);
      videoScene.appendChild(selectedImage);
      videoScene.redraw();
      ok(selectedCanvas.getBoundingClientRect().width === 8 && selectedCanvas.getBoundingClientRect().height === 6, 'canvas selector dimensions use native width and height');
      ok(selectedImage.getBoundingClientRect().width === nativeImage.naturalWidth && selectedImage.getBoundingClientRect().height === nativeImage.naturalHeight, 'image selector dimensions use natural dimensions');
      const pixelAt = (x, y) => [...surface.getContext('2d').getImageData(x, y, 1, 1).data];
      ok(pixelAt(39, 24)[2] > 180, `canvas selector renders its native source through the shared path (${pixelAt(39, 24)})`);
      const canvasBounds = selectedCanvas.getBoundingClientRect();
      ok(videoScene.elementFromPoint(canvasBounds.left + canvasBounds.width / 2, canvasBounds.top + canvasBounds.height / 2) === selectedCanvas, 'canvas selector bounds participate in hit testing');
      const imageBounds = selectedImage.getBoundingClientRect();
      ok(videoScene.elementFromPoint(imageBounds.left + imageBounds.width / 2, imageBounds.top + imageBounds.height / 2) === selectedImage, 'image selector renders its native source through the shared path');
      ok(selectedCanvas.source === nativeCanvas && selectedImage.source === nativeImage, 'selector source access returns the current native target');
      const URLApi = doc.defaultView.URL;
      const nativeCreateObjectURL = URLApi.createObjectURL.bind(URLApi), nativeRevokeObjectURL = URLApi.revokeObjectURL.bind(URLApi);
      const objectURLsCreated = [], objectURLsRevoked = [];
      URLApi.createObjectURL = blob => { const url = nativeCreateObjectURL(blob); objectURLsCreated.push({ blob, url }); return url; };
      URLApi.revokeObjectURL = url => { objectURLsRevoked.push(url); return nativeRevokeObjectURL(url); };
      const imageBlob = await new Promise(resolve => nativeCanvas.toBlob(resolve, 'image/png'));
      const imageFile = new doc.defaultView.File([imageBlob], 'native-image.png', { type: 'image/png' });
      const blobImageA = videoScene.createElement('image', { src: imageBlob, x: 38, y: 38 });
      const blobImageB = videoScene.createElement('image', { src: imageBlob, x: 48, y: 38 });
      const fileImage = videoScene.createElement('image', { src: imageFile, x: 38, y: 30 });
      videoScene.appendChild(blobImageA);
      videoScene.appendChild(blobImageB);
      videoScene.appendChild(fileImage);
      const blobImageSource = blobImageA.source;
      const fileImageSource = fileImage.source;
      ok(blobImageA.src === imageBlob && fileImage.src === imageFile && blobImageSource?.tagName === 'IMG' && fileImageSource?.tagName === 'IMG', 'File and Blob declarations preserve identity and synchronously expose pending native images');
      ok(blobImageB.source === blobImageSource && objectURLsCreated.length === 2, 'repeated File and Blob references reuse one image resource each');
      await videoScene.ready;
      videoScene.redraw();
      ok(blobImageA.source === blobImageSource && fileImage.source === fileImageSource && blobImageSource.complete && fileImageSource.complete, 'File and Blob source access preserves loaded image identity');
      ok(pixelAt(40, 40)[2] > 180 && pixelAt(40, 32)[2] > 180, 'File and Blob images decode and render through the existing image path');
      ok((await doc.defaultView.fetch(objectURLsCreated[0].url)).ok && objectURLsRevoked.length === 0, 'internally created object URLs remain valid and are retained for the document cache lifetime');
      const blobPattern = videoScene.createElement('rectangle', { x: 56, y: 38, width: 8, height: 6, fill: { type: 'pattern', src: imageBlob, repetition: 'repeat' } });
      const filePattern = videoScene.createElement('rectangle', { x: 56, y: 30, width: 8, height: 6, fill: { type: 'pattern', src: imageFile, repetition: 'repeat' } });
      videoScene.appendChild(blobPattern);
      videoScene.appendChild(filePattern);
      videoScene.redraw(blobPattern);
      ok(blobPattern.fill.src === imageBlob && pixelAt(57, 39)[2] > 180, 'Blob image pattern preserves its source and renders through createPattern');
      videoScene.redraw(filePattern);
      ok(filePattern.fill.src === imageFile && pixelAt(57, 31)[2] > 180 && objectURLsCreated.length === 2, 'File image pattern reuses the existing image node resource');
      const clonedBlobPattern = blobPattern.cloneNode();
      const blobPatternJSON = blobPattern.toJSON();
      const reconstructedBlobPattern = CoCreate.canvas.createDocument();
      reconstructedBlobPattern.load({ children: [blobPatternJSON] });
      ok(clonedBlobPattern.fill.src === imageBlob && !Object.hasOwn(blobPatternJSON.fill, 'src') && reconstructedBlobPattern.firstChild.fill.repetition === 'repeat', 'Blob pattern clone preserves identity and JSON reconstruction preserves serializable descriptor fields');
      const strokePattern = videoScene.createElement('rectangle', { x: 48, y: 30, width: 6, height: 6, fill: null, stroke: { type: 'pattern', src: imageFile, repetition: 'repeat-x' }, strokeWidth: 2 });
      videoScene.appendChild(strokePattern);
      videoScene.redraw(strokePattern);
      ok([pixelAt(48, 31), pixelAt(49, 30), pixelAt(53, 31), pixelAt(49, 35)].some(pixel => pixel[3] > 0), `native File patterns work as stroke styles as well as fills (${pixelAt(48, 31)}, ${pixelAt(49, 30)}, ${pixelAt(53, 31)}, ${pixelAt(49, 35)})`);
      const replacementBlob = new doc.defaultView.Blob([imageBlob], { type: 'image/png' });
      blobImageB.src = replacementBlob;
      const replacementBlobSource = blobImageB.source;
      ok(replacementBlob !== imageBlob && replacementBlobSource !== blobImageSource && objectURLsCreated.length === 3, 'distinct Blob objects receive distinct native resources');
      blobImageB.removeAttribute('src');
      ok(blobImageB.source === null && blobImageB.src === undefined && objectURLsRevoked.length === 0, 'removing a File or Blob source clears the property but retains cached resources until destroy');
      const unsupportedBlob = new doc.defaultView.Blob(['not an image'], { type: 'text/plain' });
      const unsupportedImage = videoScene.createElement('image', { src: unsupportedBlob });
      videoScene.appendChild(unsupportedImage);
      const unsupportedSource = unsupportedImage.source;
      await videoScene.ready;
      ok(unsupportedSource?.tagName === 'IMG' && unsupportedImage.source === null, 'unsupported Blob media settles through the existing failed-image readiness path');
      const invalidImageBlob = new doc.defaultView.Blob(['invalid PNG bytes'], { type: 'image/png' });
      const invalidImage = videoScene.createElement('image', { src: invalidImageBlob });
      videoScene.appendChild(invalidImage);
      const invalidImageSource = invalidImage.source;
      await videoScene.ready;
      ok(invalidImageSource?.tagName === 'IMG' && invalidImage.source === null, 'invalid image Blob media settles without rejecting readiness');
      const clonedBlobImage = blobImageA.cloneNode();
      const blobJSON = blobImageA.toJSON();
      ok(clonedBlobImage.src === imageBlob && !Object.hasOwn(blobJSON, 'src'), 'Blob clone preserves identity while serialization omits the native reference');
      const clonedFileImage = fileImage.cloneNode();
      const fileJSON = fileImage.toJSON();
      const reconstructedFile = CoCreate.canvas.createDocument();
      reconstructedFile.load({ children: [fileJSON] });
      ok(clonedFileImage.src === imageFile && !Object.hasOwn(fileJSON, 'src') && reconstructedFile.firstChild.src === undefined, 'File clone preserves identity while JSON reconstruction omits the runtime reference');
      fileImage.remove();
      ok(objectURLsRevoked.length === 0, 'removing a File-backed node leaves its document-cached resource alive');
      const importedSurface = doc.createElement('canvas');
      importedSurface.width = 64;
      importedSurface.height = 48;
      doc.body.appendChild(importedSurface);
      const importedDocument = CoCreate.canvas.createDocument(importedSurface);
      const importedFileImage = importedDocument.importNode(fileImage);
      importedDocument.appendChild(importedFileImage);
      const importedFileSource = importedFileImage.source;
      ok(importedFileImage.src === imageFile && importedFileSource !== fileImageSource && objectURLsCreated.length === 6, 'import preserves the original File but creates a destination-owned resource');
      await importedDocument.ready;
      importedDocument.destroy();
      ok(objectURLsRevoked.length === 1 && objectURLsRevoked[0] === objectURLsCreated[5].url, 'destination document revokes only its internally owned object URL on destroy');
      importedSurface.remove();
      const directCanvas = videoScene.createElement('image', { src: nativeCanvas, x: 0, y: 22 });
      const directImage = videoScene.createElement('image', { src: nativeImage, x: 10, y: 22 });
      const directVideo = videoScene.createElement('video', { src: first, x: 20, y: 22, width: 16, height: 12 });
      const initializedTree = videoScene.createElement('group', { children: [{ type: 'image', src: nativeCanvas }] });
      videoScene.appendChild(directCanvas);
      videoScene.appendChild(directImage);
      videoScene.appendChild(directVideo);
      ok(initializedTree.firstChild.src === nativeCanvas, 'programmatic subtree initialization preserves nested native source references');
      videoScene.redraw();
      ok(directCanvas.src === nativeCanvas && directImage.src === nativeImage && directVideo.src === first && directCanvas.source === nativeCanvas && directImage.source === nativeImage && directVideo.source === first, 'native image, canvas and video references preserve identity through declared and resolved access');
      ok(directCanvas.getBoundingClientRect().width === 8 && directCanvas.getBoundingClientRect().height === 6, 'direct Canvas source uses intrinsic dimensions');
      ok(directImage.getBoundingClientRect().width === nativeImage.naturalWidth && directImage.getBoundingClientRect().height === nativeImage.naturalHeight, 'direct image source uses intrinsic dimensions');
      ok(pixelAt(2, 24)[2] > 180 && pixelAt(22, 24)[0] > 200, 'direct Canvas and video references render through the shared path');
      const directVideoBounds = directVideo.getBoundingClientRect();
      ok(videoScene.elementFromPoint(directVideoBounds.left + 4, directVideoBounds.top + 4) === directVideo, 'direct video bounds participate in hit testing');
      const directCrop = videoScene.createElement('image', { src: nativeCanvas, x: 38, y: 22, crop: { x: 1, y: 1, width: 4, height: 3 }, width: 8, height: 6 });
      videoScene.appendChild(directCrop);
      videoScene.redraw(directCrop);
      ok(directCrop.getBoundingClientRect().width === 8 && directCrop.getBoundingClientRect().height === 6, 'direct native source supports crop and explicit dimension overrides');
      ok(videoScene.elementFromPoint(directCrop.getBoundingClientRect().left + 2, directCrop.getBoundingClientRect().top + 2) === directCrop, 'direct native source bounds participate in hit testing');

      const directBitmap = await doc.defaultView.createImageBitmap(nativeCanvas);
      const bitmapNode = videoScene.createElement('image', { src: directBitmap, x: 50, y: 22 });
      videoScene.appendChild(bitmapNode);
      videoScene.redraw(bitmapNode);
      ok(bitmapNode.src === directBitmap && bitmapNode.getBoundingClientRect().width === 8 && bitmapNode.getBoundingClientRect().height === 6, 'ImageBitmap source identity and dimensions are preserved');
      const offscreen = new doc.defaultView.OffscreenCanvas(5, 4);
      offscreen.getContext('2d').fillStyle = '#e0a020';
      offscreen.getContext('2d').fillRect(0, 0, 5, 4);
      const offscreenNode = videoScene.createElement('image', { src: offscreen, x: 50, y: 30 });
      videoScene.appendChild(offscreenNode);
      videoScene.redraw(offscreenNode);
      ok(offscreenNode.src === offscreen && offscreenNode.getBoundingClientRect().width === 5 && offscreenNode.getBoundingClientRect().height === 4, 'OffscreenCanvas source identity and dimensions are preserved');
      ok(pixelAt(52, 32)[0] > 180, 'OffscreenCanvas source renders natively');
      const svg = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
      const svgImage = doc.createElementNS('http://www.w3.org/2000/svg', 'image');
      svgImage.setAttribute('width', '8');
      svgImage.setAttribute('height', '6');
      svgImage.setAttribute('href', nativeCanvas.toDataURL());
      svg.appendChild(svgImage);
      const svgLoaded = new Promise((resolve, reject) => { svgImage.addEventListener('load', resolve, { once: true }); svgImage.addEventListener('error', reject, { once: true }); });
      doc.body.appendChild(svg);
      await Promise.race([svgLoaded, new Promise((_, reject) => setTimeout(() => reject(new Error('SVG image source timeout')), 3000))]);
      const svgNode = videoScene.createElement('image', { src: svgImage, x: 38, y: 30 });
      videoScene.appendChild(svgNode);
      videoScene.redraw(svgNode);
      ok(svgNode.src === svgImage && svgNode.getBoundingClientRect().width === 8 && svgNode.getBoundingClientRect().height === 6, 'SVGImageElement source identity and dimensions are preserved');
      ok(pixelAt(40, 32)[2] > 180, 'SVGImageElement source renders natively');
      let videoFrame = null;
      if (typeof doc.defaultView.VideoFrame === 'function') {
        videoFrame = new doc.defaultView.VideoFrame(nativeCanvas, { timestamp: 0 });
        const frameNode = videoScene.createElement('image', { src: videoFrame, x: 56, y: 30 });
        videoScene.appendChild(frameNode);
        videoScene.redraw(frameNode);
        ok(frameNode.src === videoFrame && frameNode.getBoundingClientRect().width === videoFrame.displayWidth && frameNode.getBoundingClientRect().height === videoFrame.displayHeight, 'VideoFrame source identity and display dimensions are preserved');
      }
      const closedBitmap = await doc.defaultView.createImageBitmap(nativeCanvas);
      closedBitmap.close();
      const closedNode = videoScene.createElement('image', { src: closedBitmap, x: 56, y: 38 });
      const unaffectedNode = videoScene.createElement('rectangle', { x: 4, y: 42, width: 6, height: 4, fill: '#e02020' });
      const closedPatternNode = videoScene.createElement('rectangle', { x: 56, y: 38, width: 8, height: 6, fill: { type: 'pattern', src: closedBitmap, repetition: 'repeat' } });
      videoScene.appendChild(closedNode);
      videoScene.appendChild(unaffectedNode);
      videoScene.appendChild(closedPatternNode);
      videoScene.redraw();
      ok(pixelAt(6, 43)[0] > 180, 'closed native sources do not interrupt unrelated graphical rendering');
      const patternNativeSources = [
        ['HTMLImageElement', nativeImage], ['SVGImageElement', svgImage], ['HTMLVideoElement', first],
        ['HTMLCanvasElement', nativeCanvas], ['OffscreenCanvas', offscreen], ['ImageBitmap', directBitmap],
        ...(videoFrame ? [['VideoFrame', videoFrame]] : [])
      ];
      const patternContext = surface.getContext('2d');
      const patternNodes = [];
      try { patternSupport.ClosedImageBitmap = !!patternContext.createPattern(closedBitmap, 'repeat'); }
      catch { patternSupport.ClosedImageBitmap = false; }
      for (const [name, source] of patternNativeSources) {
        try { patternSupport[name] = !!patternContext.createPattern(source, 'repeat'); }
        catch { patternSupport[name] = false; }
      }
      ok(patternSupport.HTMLImageElement && patternSupport.HTMLVideoElement && patternSupport.HTMLCanvasElement, 'native createPattern supports core image, video and Canvas sources in this browser');
      for (let i = 0; i < patternNativeSources.length; i++) {
        const [name, source] = patternNativeSources[i];
        const patternNode = videoScene.createElement('rectangle', { x: i * 8, y: 40, width: 8, height: 6, fill: { type: 'pattern', src: source, repetition: 'repeat', transform: [1, 0, 0, 1, 0, 0] } });
        patternNodes.push(patternNode);
        videoScene.appendChild(patternNode);
        ok(patternNode.fill.src === source && patternNode.getValue('fill.src') === source, `${name} pattern source preserves native identity through nested property access`);
        videoScene.redraw(patternNode);
        if (patternSupport[name]) ok(pixelAt(i * 8 + 1, 41)[3] > 0, `${name} pattern renders through native createPattern`);
        else ok(pixelAt(i * 8 + 1, 41)[3] === 0, `${name} pattern gracefully skips an unsupported native source`);
      }
      patternSupport.supported = Object.keys(patternSupport).filter(name => patternSupport[name]).join(',');
      videoScene.redraw(patternNodes[2]);
      ok(pixelAt(17, 41)[0] > 180, 'direct HTMLVideoElement pattern renders its current frame');
      await first.play();
      const nextVideoFrame = new Promise(resolve => first.requestVideoFrameCallback(resolve));
      first.__sourceCanvas.getContext('2d').fillStyle = '#2040e0';
      first.__sourceCanvas.getContext('2d').fillRect(0, 0, 32, 32);
      first.srcObject.getVideoTracks()[0].requestFrame?.();
      await nextVideoFrame;
      first.pause();
      videoScene.redraw(patternNodes[2]);
      ok(pixelAt(17, 41)[2] > 180 && pixelAt(17, 41)[0] < 50, 'targeted redraw reflects updated native video content in a pattern');
      const selectorImagePattern = videoScene.createElement('rectangle', { x: 16, y: 40, width: 8, height: 6, fill: { type: 'pattern', src: 'selector:#image-source' } });
      const selectorCanvasPattern = videoScene.createElement('rectangle', { x: 0, y: 40, width: 8, height: 6, fill: { type: 'pattern', src: 'selector:#canvas-source' } });
      const selectorVideoPattern = videoScene.createElement('rectangle', { x: 8, y: 40, width: 8, height: 6, fill: { type: 'pattern', src: 'selector:#movie-source' } });
      for (const node of [selectorImagePattern, selectorCanvasPattern, selectorVideoPattern]) videoScene.appendChild(node);
      videoScene.redraw(selectorCanvasPattern);
      ok(pixelAt(1, 41)[2] > 180, 'Canvas selector pattern uses the current native selector target');
      videoScene.redraw(selectorVideoPattern);
      ok(pixelAt(9, 41)[2] > 180, 'video selector pattern uses the current native selector target');
      videoScene.redraw(selectorImagePattern);
      ok(pixelAt(17, 41)[2] > 180, 'image selector pattern uses the current native selector target');
      const dynamicSelectorPattern = videoScene.createElement('rectangle', { x: 24, y: 40, width: 8, height: 6, fill: { type: 'pattern', src: 'selector:#pattern-dynamic' } });
      videoScene.appendChild(dynamicSelectorPattern);
      videoScene.redraw(dynamicSelectorPattern);
      ok(pixelAt(25, 41)[3] === 0, 'missing selector pattern remains non-drawable without disturbing other nodes');
      const firstPatternTarget = doc.createElement('canvas');
      firstPatternTarget.id = 'pattern-dynamic';
      firstPatternTarget.width = firstPatternTarget.height = 2;
      firstPatternTarget.getContext('2d').fillStyle = '#e02020';
      firstPatternTarget.getContext('2d').fillRect(0, 0, 2, 2);
      doc.body.appendChild(firstPatternTarget);
      videoScene.redraw(dynamicSelectorPattern);
      ok(pixelAt(25, 41)[0] > 180, 'selector pattern discovers a target inserted after its graphical node');
      firstPatternTarget.remove();
      videoScene.redraw(dynamicSelectorPattern);
      ok(pixelAt(25, 41)[3] === 0, 'selector pattern stops drawing after its target is removed');
      const replacementPatternTarget = doc.createElement('canvas');
      replacementPatternTarget.id = 'pattern-dynamic';
      replacementPatternTarget.width = replacementPatternTarget.height = 2;
      replacementPatternTarget.getContext('2d').fillStyle = '#2040e0';
      replacementPatternTarget.getContext('2d').fillRect(0, 0, 2, 2);
      doc.body.appendChild(replacementPatternTarget);
      videoScene.redraw(dynamicSelectorPattern);
      ok(pixelAt(25, 41)[2] > 180, 'redraw resolves a replacement selector target for a dynamic pattern');
      replacementPatternTarget.remove();
      const dynamicPatternSurface = doc.createElement('canvas');
      dynamicPatternSurface.width = dynamicPatternSurface.height = 2;
      const dynamicPatternContext = dynamicPatternSurface.getContext('2d');
      dynamicPatternContext.fillStyle = '#e02020';
      dynamicPatternContext.fillRect(0, 0, 2, 2);
      const dynamicPattern = videoScene.createElement('rectangle', { x: 0, y: 40, width: 8, height: 6, fill: { type: 'pattern', src: dynamicPatternSurface, repetition: 'repeat', transform: [1, 0, 0, 1, 1, 0] } });
      videoScene.appendChild(dynamicPattern);
      videoScene.redraw(dynamicPattern);
      ok(pixelAt(1, 41)[0] > 180 && pixelAt(1, 41)[2] < 50, 'native Canvas pattern renders its initial source content');
      dynamicPatternContext.fillStyle = '#2040e0';
      dynamicPatternContext.fillRect(0, 0, 2, 2);
      videoScene.redraw(dynamicPattern);
      ok(pixelAt(1, 41)[2] > 180 && pixelAt(1, 41)[0] < 50, 'targeted redraw recreates a pattern from current Canvas source content');
      const clonedPattern = dynamicPattern.cloneNode();
      const importedPattern = CoCreate.canvas.createDocument().importNode(dynamicPattern);
      ok(clonedPattern.fill.src === dynamicPatternSurface && importedPattern.fill.src === dynamicPatternSurface, 'pattern clone and import preserve nested native source identity');
      const serializedPattern = dynamicPattern.toJSON();
      ok(!Object.hasOwn(serializedPattern.fill, 'src') && serializedPattern.fill.repetition === 'repeat' && serializedPattern.fill.transform[4] === 1, 'pattern JSON omits native src but preserves serializable repetition and transform properties');
      const patternReplacement = videoScene.createElement('rectangle', { fill: { type: 'pattern', src: nativeCanvas, repetition: 'repeat-x' } });
      patternReplacement.setValue(nativeImage, 'fill.src');
      ok(patternReplacement.fill.src === nativeImage && patternReplacement.getValue('fill.src') === nativeImage, 'nested setValue replaces a native pattern source by identity');
      patternReplacement.fill.src = 'selector:#canvas-source';
      ok(patternReplacement.fill.src === 'selector:#canvas-source', 'nested property assignment replaces native pattern source with a selector string');
      delete patternReplacement.fill.src;
      ok(patternReplacement.fill.src === undefined && !Object.hasOwn(patternReplacement.toJSON().fill, 'src'), 'nested pattern source removal clears the declaration and JSON value');
      CoCreate.canvas.register('custom-pattern-copy-probe', { draw() {}, localBounds() { return [0, 0, 1, 1]; } });
      const customPatternSource = { type: 'pattern', src: nativeCanvas, repetition: 'repeat' };
      const customPatternNode = videoScene.createElement('custom-pattern-copy-probe', { textureDeclaration: customPatternSource });
      customPatternSource.repetition = 'no-repeat';
      ok(customPatternNode.textureDeclaration.src === nativeCanvas && customPatternNode.textureDeclaration.repetition === 'repeat', 'custom graphical properties isolate serializable pattern fields and preserve arbitrary nested native source identity');
      const customPatternClone = customPatternNode.cloneNode();
      const customPatternImport = CoCreate.canvas.createDocument().importNode(customPatternNode);
      ok(customPatternClone.textureDeclaration.src === nativeCanvas && customPatternImport.textureDeclaration.src === nativeCanvas, 'custom pattern properties preserve native identity through shallow clone and import');
      ok(!Object.hasOwn(customPatternNode.toJSON().textureDeclaration, 'src'), 'custom pattern serialization omits the native source while retaining serializable declaration fields');
      const replaceNode = videoScene.createElement('image', { src: nativeImage, x: 0, y: 36 });
      videoScene.appendChild(replaceNode);
      const sourceObserver = new CoCreate.canvas.CanvasMutationObserver(() => {});
      sourceObserver.observe(replaceNode, { attributes: true });
      replaceNode.setValue(nativeCanvas, 'src');
      ok(replaceNode.src === nativeCanvas, 'setValue replaces a native source without copying it');
      ok(replaceNode.getValue('src') === nativeCanvas, 'getValue reads back the native source reference');
      replaceNode.setValue(imageFile, 'src');
      ok(replaceNode.src === imageFile && replaceNode.getValue('src') === imageFile, 'setValue preserves a native File reference without serialization');
      replaceNode.src = nativeCanvas;
      ok(sourceObserver.takeRecords().at(-1)?.newValue === nativeCanvas, 'source mutation records preserve native reference identity');
      replaceNode.setAttribute('src', 'selector:#image-source');
      ok(replaceNode.src === 'selector:#image-source', 'native-to-string replacement preserves the string declaration');
      replaceNode.src = nativeImage;
      ok(replaceNode.src === nativeImage, 'string-to-native property replacement preserves source identity');
      replaceNode.removeAttribute('src');
      ok(replaceNode.src === undefined && !replaceNode.hasAttribute('src'), 'removing src clears the native reference');
      replaceNode.src = nativeCanvas;
      const clonedNative = replaceNode.cloneNode();
      const deepParent = videoScene.createElement('group');
      deepParent.appendChild(videoScene.createElement('image', { src: nativeImage }));
      const deepClone = deepParent.cloneNode(true);
      const importDocument = CoCreate.canvas.createDocument();
      const importedNative = importDocument.importNode(deepParent, true);
      ok(clonedNative.src === nativeCanvas && deepClone.firstChild.src === nativeImage && importedNative.firstChild.src === nativeImage, 'clone and import preserve native references and renew Canvas node identities');
      ok(clonedNative._id !== replaceNode._id && importedNative._id !== deepParent._id, 'native-source clone and import renew graphical IDs');
      const nativeJSON = replaceNode.toJSON();
      const reconstructedNative = CoCreate.canvas.createDocument();
      reconstructedNative.load({ children: [nativeJSON] });
      ok(!Object.hasOwn(nativeJSON, 'src') && reconstructedNative.firstChild.src === undefined, 'JSON omits nonserializable native source references during reconstruction');
      ok(nativeJSON.width === replaceNode.width && !JSON.stringify(nativeJSON).includes('HTMLCanvasElement'), 'ordinary serializable properties remain in JSON without native object placeholders');
      CoCreate.canvas.register('native-source-probe', { draw(_context, runtime) { window.__nativeSource = runtime.source(this.src, 'image'); }, localBounds() { return [0, 0, 1, 1]; } });
      const identityProbe = videoScene.createElement('native-source-probe', { src: nativeCanvas });
      videoScene.appendChild(identityProbe);
      videoScene.redraw(identityProbe);
      ok(window.__nativeSource === nativeCanvas, 'shared source resolver returns native references directly');
      delete window.__nativeSource;
      ok(nativeCanvas.width === 8 && first.paused && first.srcObject, 'Canvas does not alter externally owned Canvas or video state');
      if (videoFrame) ok(videoFrame.displayWidth > 0, 'Canvas leaves externally owned VideoFrame open');
      sourceObserver.disconnect();
      await first.play();
      await new Promise(resolve => setTimeout(resolve, 200));
      videoScene.redraw(videoNode);
      const externallyRedrawnPixel = videoPixel();
      first.pause();
      ok(externallyRedrawnPixel[3] === 255 && !first.ended, 'external native video remains frame-driven through explicit redraw');
      const savedVideo = videoScene.toJSON();
      const restoredVideo = CoCreate.canvas.createDocument();
      restoredVideo.load(savedVideo);
      ok(canonical(restoredVideo.toJSON()) === canonical(savedVideo), 'video serialization round trip without surface');
      ok(videoNode.cloneNode().src === '#movie-source', 'video clone retains selector');
      const imported = restoredVideo.importNode(videoNode);
      ok(imported.type === 'video' && imported.src === '#movie-source', 'video import retains selector');
      videoNode.src = '[';
      blank('invalid selector draws nothing');
      videoNode.src = '#movie-source';
      for (const width of [0, -1, 'invalid']) {
        videoNode.width = width;
        blank('invalid video width draws nothing');
      }
      videoNode.width = 24;
      first.remove();
      blank('removed video source draws nothing');
      const second = await makeVideo('#0000ff');
      videoScene.redraw();
      ok(videoPixel()[2] > 200 && videoPixel()[0] < 40, 'replacement video resolves without replacing graphical node');
      ok(videoPixel()[2] > 180, 'externally controlled video redraw captures a later native frame');
      ok(videoScene.querySelector('#movie') === videoNode, 'video node identity preserved');
      second.remove();
      blank('removed replacement draws nothing');

      const recordedCanvas = doc.createElement('canvas');
      recordedCanvas.width = recordedCanvas.height = 16;
      const recordedContext = recordedCanvas.getContext('2d');
      recordedContext.fillStyle = '#f02030';
      recordedContext.fillRect(0, 0, 16, 16);
      const recordedStream = recordedCanvas.captureStream(12);
      streams.push(recordedStream);
      const recordedTrack = recordedStream.getVideoTracks()[0];
      let recordedFrame = 0;
      const Recorder = doc.defaultView.MediaRecorder;
      const recorder = new Recorder(recordedStream, { mimeType: 'video/webm;codecs=vp8' });
      const chunks = [];
      const mediaBlob = await new Promise((resolve, reject) => {
        recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
        recorder.onerror = event => reject(event.error || new Error('MediaRecorder failed'));
        recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType }));
        const frameTimer = setInterval(() => { recordedContext.fillStyle = recordedFrame++ % 2 ? '#f02030' : '#f82038'; recordedContext.fillRect(0, 0, 16, 16); recordedTrack.requestFrame?.(); }, 60);
        recorder.start();
        setTimeout(() => { clearInterval(frameTimer); recorder.stop(); }, 900);
      });
      const blobUrl = doc.defaultView.URL.createObjectURL(mediaBlob);
      const directMediaVideo = doc.createElement('video');
      directMediaVideo.muted = true;
      directMediaVideo.src = blobUrl;
      videos.push(directMediaVideo);
      await new Promise((resolve, reject) => {
        if (directMediaVideo.readyState >= 2) return resolve();
        directMediaVideo.addEventListener('loadeddata', resolve, { once: true });
        directMediaVideo.addEventListener('error', () => reject(new Error('Direct native video failed to load')), { once: true });
      });
      const directMediaNode = videoScene.createElement('video', { src: directMediaVideo, x: 4, y: 30, width: 12, height: 12 });
      videoScene.appendChild(directMediaNode);
      ok(directMediaNode.src === directMediaVideo, 'direct native video reference remains externally accessible through src');
      await directMediaVideo.play();
      await new Promise(resolve => setTimeout(resolve, 100));
      directMediaVideo.pause();
      if (directMediaVideo.seekable.length) {
        const seeked = new Promise(resolve => directMediaVideo.addEventListener('seeked', resolve, { once: true }));
        directMediaVideo.currentTime = Math.min(0.1, directMediaVideo.duration / 2);
        await seeked;
      }
      videoScene.redraw(directMediaNode);
      ok(directMediaVideo.paused && pixelAt(8, 34)[0] > 180, 'direct native video remains natively playable, seekable and drawable');
      const videoFile = new doc.defaultView.File([mediaBlob], 'native-video.webm', { type: mediaBlob.type || 'video/webm' });
      const blobVideoA = videoScene.createElement('video', { src: mediaBlob, x: 4, y: 30, width: 12, height: 12 });
      const blobVideoB = videoScene.createElement('video', { src: mediaBlob, x: 18, y: 30, width: 12, height: 12 });
      const fileVideo = videoScene.createElement('video', { src: videoFile, x: 32, y: 30, width: 12, height: 12 });
      for (const node of [blobVideoA, blobVideoB, fileVideo]) videoScene.appendChild(node);
      const blobVideoSource = blobVideoA.source, fileVideoSource = fileVideo.source;
      const blobVideoPattern = videoScene.createElement('rectangle', { x: 48, y: 30, width: 12, height: 12, fill: { type: 'pattern', src: mediaBlob, repetition: 'repeat' } });
      const fileVideoPattern = videoScene.createElement('rectangle', { x: 48, y: 12, width: 12, height: 12, fill: { type: 'pattern', src: videoFile, repetition: 'repeat' } });
      for (const node of [blobVideoPattern, fileVideoPattern]) videoScene.appendChild(node);
      ok(blobVideoA.src === mediaBlob && fileVideo.src === videoFile && blobVideoSource?.tagName === 'VIDEO' && fileVideoSource?.tagName === 'VIDEO', 'File and Blob video declarations synchronously expose pending native videos');
      ok(blobVideoPattern.fill.src === mediaBlob && fileVideoPattern.fill.src === videoFile && objectURLsCreated.length === 9, 'video File and Blob patterns reuse resources discovered by compatible video nodes');
      ok(blobVideoB.source === blobVideoSource && objectURLsCreated.length === 9, 'repeated video File and Blob references reuse one native resource each');
      const mediaReader = new FileReader();
      const mediaDataUrl = await new Promise((resolve, reject) => {
        mediaReader.onload = () => resolve(mediaReader.result);
        mediaReader.onerror = () => reject(mediaReader.error);
        mediaReader.readAsDataURL(mediaBlob);
      });
      CoCreate.canvas.register('video-source-probe', {
        draw(_context, runtime) { (window.__videoResources ||= []).push(runtime.source(this.src, 'video')); },
        localBounds() { return [0, 0, 1, 1]; }
      });
      window.__videoResources = [];
      const blobNode = videoScene.createElement('video', { src: `url:${blobUrl}`, x: 4, y: 30, width: 12, height: 12 });
      const blobReuseNode = videoScene.createElement('video', { src: `url:${blobUrl}`, x: 18, y: 30, width: 12, height: 12 });
      const dataNode = videoScene.createElement('video', { src: `url:${mediaDataUrl}`, x: 32, y: 30, width: 12, height: 12 });
      const blobProbe = videoScene.createElement('video-source-probe', { src: `url:${blobUrl}`, x: 48, y: 30 });
      const dataProbe = videoScene.createElement('video-source-probe', { src: `url:${mediaDataUrl}`, x: 54, y: 30 });
      const urlVideoPattern = videoScene.createElement('rectangle', { x: 56, y: 40, width: 8, height: 6, fill: { type: 'pattern', src: `url:${blobUrl}`, repetition: 'repeat' } });
      for (const node of [blobNode, blobReuseNode, dataNode, blobProbe, dataProbe, urlVideoPattern]) videoScene.appendChild(node);
      videoScene.redraw();
      const blobResource = window.__videoResources[0], dataResource = window.__videoResources[1];
      await videoScene.ready;
      videoScene.redraw();
      ok(blobResource === window.__videoResources[2], 'same video URL reuses one per-document native resource');
      ok(blobResource.image.tagName === 'VIDEO' && dataResource.image.tagName === 'VIDEO', 'Blob and data URLs create native video elements');
      ok(blobResource.status === 'loaded' && dataResource.status === 'loaded', 'video readiness settles when drawable frame data is available');
      ok(blobResource.image.paused && dataResource.image.paused && !blobResource.image.autoplay, 'video URL resources load without automatic playback');
      ok(blobNode.source === blobResource.image && dataNode.source === dataResource.image && blobNode.src === `url:${blobUrl}`, 'URL video source accessor returns resolved native media and preserves its declaration');
      ok(blobVideoA.source === blobVideoSource && fileVideo.source === fileVideoSource && blobVideoSource.readyState >= 2 && fileVideoSource.readyState >= 2 && blobVideoSource.paused && fileVideoSource.paused, 'File and Blob video sources remain stable and paused after drawable readiness');
      videoScene.redraw(blobVideoPattern);
      ok(pixelAt(52, 34)[0] > 180, 'video Blob pattern loads and renders with MIME-selected video resources');
      videoScene.redraw(fileVideoPattern);
      ok(pixelAt(52, 16)[0] > 180, 'video File pattern loads and renders with MIME-selected video resources');
      videoScene.redraw(urlVideoPattern);
      ok(pixelAt(57, 41)[0] > 180, 'explicit url: video pattern shares native video URL resource infrastructure');
      videoScene.redraw(blobNode);
      ok(pixelAt(8, 34)[0] > 180 && pixelAt(8, 34)[1] < 80, `native video URL resource draws its decoded frame (${pixelAt(8, 34)}, ${blobResource.image.readyState}, ${blobResource.image.videoWidth}x${blobResource.image.videoHeight}, ${blobResource.image.currentTime}/${blobResource.image.duration}, ${blobResource.image.paused})`);
      videoScene.redraw(blobVideoA);
      ok(pixelAt(8, 34)[0] > 180, 'direct Blob video draws through targeted redraw');
      fileVideoSource.muted = true;
      fileVideoSource.loop = true;
      fileVideoSource.playbackRate = 1;
      await fileVideoSource.play();
      await new Promise(resolve => setTimeout(resolve, 100));
      fileVideoSource.pause();
      const seekTarget = Math.min(0.2, Math.max(0, fileVideoSource.duration / 2));
      const canSeekFileVideo = fileVideoSource.seekable.length > 0;
      if (canSeekFileVideo && Math.abs(fileVideoSource.currentTime - seekTarget) > 0.01) {
        const seeked = new Promise(resolve => fileVideoSource.addEventListener('seeked', resolve, { once: true }));
        fileVideoSource.currentTime = seekTarget;
        await seeked;
      }
      videoScene.redraw(fileVideo);
      ok(fileVideoSource.paused && fileVideoSource.muted && fileVideoSource.loop && fileVideoSource.playbackRate === 1 && canSeekFileVideo && Math.abs(fileVideoSource.currentTime - seekTarget) < 0.05 && fileVideoSource.duration > 0 && pixelAt(36, 34)[0] > 180, `resolved native File video supports play, pause, seek and redraw without Canvas playback methods (${fileVideoSource.paused}, ${fileVideoSource.currentTime}, ${fileVideoSource.duration}, ${pixelAt(36, 34)})`);
      blobVideoA.src = videoFile;
      ok(blobVideoA.source === fileVideoSource && blobVideoA.src === videoFile, 'replacing a Blob video with a File reuses the compatible File resource');

      const pendingSurface = doc.createElement('canvas');
      const pendingDocument = CoCreate.canvas.createDocument(pendingSurface);
      const pendingNode = pendingDocument.createElement('rectangle', { fill: { type: 'pattern', src: videoFile, repetition: 'repeat' } });
      pendingDocument.appendChild(pendingNode);
      pendingDocument.redraw();
      const pendingReady = pendingDocument.ready;
      pendingDocument.destroy();
      await pendingReady;
      ok(pendingNode.fill.src === videoFile && pendingNode.fill.type === 'pattern', 'pending File video pattern retains its declared native source during destruction');
      ok(objectURLsRevoked.length === 2 && objectURLsRevoked[1] === objectURLsCreated.at(-1).url, 'pending document destruction revokes its own internally generated object URL');
      await videoScene.ready;
      await first.play();
      videoScene.destroy();
      ok(first.srcObject && !first.paused && nativeCanvas.width === 8 && directBitmap.width === 8 && offscreen.width === 5 && svgImage.width.baseVal.value === 8 && directMediaVideo.src === blobUrl && (!videoFrame || videoFrame.displayWidth > 0), 'destroy leaves externally supplied native sources intact');
      const ownedURLs = objectURLsCreated.map(item => item.url).filter(url => url !== blobUrl);
      ok(objectURLsRevoked.length === ownedURLs.length && new Set(objectURLsRevoked).size === objectURLsRevoked.length && ownedURLs.every(url => objectURLsRevoked.includes(url)) && !objectURLsRevoked.includes(blobUrl), 'destroy revokes each Canvas-owned URL once and preserves the external Blob URL');
      const revokeCount = objectURLsRevoked.length;
      videoScene.destroy();
      ok(objectURLsRevoked.length === revokeCount, 'repeated document destruction does not revoke object URLs twice');
      directBitmap.close();
      videoFrame?.close();
      svg.remove();
      first.pause();
      ok((await fetch(blobUrl)).ok, 'Canvas destroy does not revoke an externally owned video Blob URL');
      URLApi.createObjectURL = nativeCreateObjectURL;
      URLApi.revokeObjectURL = nativeRevokeObjectURL;
      nativeRevokeObjectURL(blobUrl);
      delete window.__videoResources;
    } finally {
      videoScene.destroy();
      for (const video of videos) { video.pause(); video.srcObject = null; video.remove(); }
      for (const stream of streams) for (const track of stream.getTracks()) track.stop();
      frame.remove();
    }

    const NativeImage = window.Image;
    let imageCreations = 0;
    window.Image = class extends NativeImage {
      constructor() { super(); imageCreations++; }
    };
    const sourceCanvas = document.createElement('canvas');
    sourceCanvas.width = 80;
    sourceCanvas.height = 12;
    const sourceDocument = CoCreate.canvas.createDocument(sourceCanvas);
    const dataSourceCanvas = document.createElement('canvas');
    dataSourceCanvas.width = dataSourceCanvas.height = 8;
    dataSourceCanvas.getContext('2d').fillStyle = '#20c050';
    dataSourceCanvas.getContext('2d').fillRect(0, 0, 8, 8);
    const dataSource = dataSourceCanvas.toDataURL();
    const blobSource = URL.createObjectURL(new Blob([
      '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="#20c050"/></svg>'
    ], { type: 'image/svg+xml' }));
    const sourceNodes = [
      sourceDocument.createElement('image', { x: 0, width: 8, height: 8, src: 'http://canvas.test/assets/shared.svg' }),
      sourceDocument.createElement('image', { x: 12, width: 8, height: 8, src: 'shared.svg' }),
      sourceDocument.createElement('image', { x: 24, width: 8, height: 8, src: './shared.svg' }),
      sourceDocument.createElement('image', { x: 36, width: 8, height: 8, src: dataSource }),
      sourceDocument.createElement('image', { x: 48, width: 8, height: 8, src: blobSource }),
      sourceDocument.createElement('image', { x: 60, width: 8, height: 8, src: 'http://canvas.test/assets/shared.svg#icon' }),
      sourceDocument.createElement('rectangle', {
        x: 72, width: 8, height: 8,
        fill: { type: 'pattern', src: dataSource, repetition: 'repeat' }
      })
    ];
    for (const node of sourceNodes) sourceDocument.appendChild(node);
    sourceDocument.redraw();
    await sourceDocument.ready;
    sourceDocument.redraw();
    const sourceContext = sourceCanvas.getContext('2d');
    for (const x of [4, 16, 28, 40, 52, 64, 76])
      ok(sourceContext.getImageData(x, 4, 1, 1).data[3] === 255, `source at x=${x} renders`);
    ok(sourceNodes[0].source?.tagName === 'IMG' && sourceNodes[0].source === sourceNodes[0].source, 'URL image source access returns the cached native image synchronously');
    ok(imageCreations === 6, 'image and pattern references to the same URL reuse one cached native image');
    ok(sourceNodes[5].src === 'http://canvas.test/assets/shared.svg#icon', 'image URL fragments remain URL fragments');
    sourceDocument.destroy();
    ok((await fetch(blobSource)).ok, 'Canvas does not revoke an externally created Blob URL');
    URL.revokeObjectURL(blobSource);

    const nativeImage = document.createElement('img');
    nativeImage.id = 'source-image';
    const nativeVideo = document.createElement('video');
    nativeVideo.id = 'legacy-video';
    nativeVideo.className = 'active';
    const nativeCanvas = document.createElement('canvas');
    nativeCanvas.id = 'source-canvas';
    document.body.append(nativeImage, nativeVideo, nativeCanvas);
    window.__resolvedSources = Object.create(null);
    CoCreate.canvas.register('source-probe', {
      draw(_context, runtime) {
        window.__resolvedSources[this.id] = runtime.source(this.src, this.sourceType);
      },
      localBounds() { return [0, 0, 1, 1]; }
    });
    const probeSurface = document.createElement('canvas');
    const probeDocument = CoCreate.canvas.createDocument(probeSurface);
    const probe = (id, src, sourceType = 'image') => {
      const node = probeDocument.createElement('source-probe', { id, src, sourceType });
      probeDocument.appendChild(node);
      return node;
    };
    probe('selected-image', 'selector:#source-image');
    probe('selected-video', 'selector:video.active', 'video');
    probe('selected-canvas', 'selector:#source-canvas');
    probe('legacy-video', '#legacy-video', 'video');
    probe('missing', 'selector:#missing');
    probe('invalid', 'selector:[');
    probe('empty-selector', 'selector:');
    probe('video-url', 'url:data:video/mp4;base64,AA==', 'video');
    probeDocument.redraw();
    ok(window.__resolvedSources['selected-image'] === nativeImage, 'explicit selector returns the original HTMLImageElement');
    ok(window.__resolvedSources['selected-video'] === nativeVideo, 'explicit CSS selector returns the original HTMLVideoElement');
    ok(window.__resolvedSources['selected-canvas'] === nativeCanvas, 'explicit selector returns the original HTMLCanvasElement');
    ok(window.__resolvedSources['legacy-video'] === nativeVideo, 'unprefixed video selector remains compatible');
    ok(window.__resolvedSources.missing === null && window.__resolvedSources.invalid === null && window.__resolvedSources['empty-selector'] === null, 'missing and invalid explicit selectors resolve nonfatally');
    ok(window.__resolvedSources['video-url']?.kind === 'video' && window.__resolvedSources['video-url']?.image?.tagName === 'VIDEO' && window.__resolvedSources['video-url']?.image?.paused, 'url: creates a native video resource without starting playback');
    const firstTarget = document.createElement('canvas');
    firstTarget.id = 'dynamic-source';
    document.body.append(firstTarget);
    const dynamicProbe = probe('dynamic', 'selector:#dynamic-source');
    probeDocument.redraw();
    ok(window.__resolvedSources.dynamic === firstTarget, 'selector resolves a target inserted after document creation');
    ok(dynamicProbe.source === firstTarget, 'source accessor returns a pending or loaded selector target synchronously');
    firstTarget.remove();
    probeDocument.redraw();
    ok(window.__resolvedSources.dynamic === null && dynamicProbe.source === null, 'selector stops resolving a removed target');
    const replacementTarget = document.createElement('canvas');
    replacementTarget.id = 'dynamic-source';
    document.body.append(replacementTarget);
    probeDocument.redraw(dynamicProbe);
    ok(window.__resolvedSources.dynamic === replacementTarget && dynamicProbe.source === replacementTarget, 'targeted redraw and source access resolve a replacement selector target');
    ok(imageCreations === 6, 'selector and video URL resolution create no image requests');
    const invalidVideoResource = window.__resolvedSources['video-url'];
    await probeDocument.ready;
    ok(invalidVideoResource.status === 'failed', 'native media errors settle document readiness');
    const imageTypedProbe = probe('image-typed-media', 'data:video/mp4;base64,AA==');
    probeDocument.redraw(imageTypedProbe);
    const imageTypedResource = window.__resolvedSources['image-typed-media'];
    ok(imageTypedResource !== invalidVideoResource && imageTypedResource.kind === 'image', 'resource cache separates image and video consumers of the same URL');
    ok(imageCreations === 7, 'the distinct image resource uses the existing image cache path');
    await probeDocument.ready;
    window.Image = NativeImage;
    probeDocument.destroy();
    for (const element of [nativeImage, nativeVideo, nativeCanvas, replacementTarget]) element.remove();
    delete window.__resolvedSources;
    return `PASS: ${cases.length} graphical objects plus native video, generalized patterns (${patternSupport.supported}), URL and File/Blob sources, shared properties, path commands, rendering pixels, reactivity, geometry, transforms, hits and serialization`;
  });
  console.log(result);
} finally {
  await browser.close();
}
