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
const executablePath = process.env.CHROMIUM_PATH || '/home/ubuntu/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
const bundlePath = process.env.BENCH_BUNDLE_PATH || resolve(root, 'dist/CoCreate-canvas.min.js');
if (!existsSync(bundlePath)) throw new Error(`Canvas bundle not found: ${bundlePath}`);
const label = process.env.BENCH_LABEL || 'integrated-v12';
const sizes = (process.env.BENCH_SIZES || '100,1000,10000,100000').split(',').map(Number);
const repeats = Number(process.env.BENCH_REPEATS || 5);
const profileSize = Number(process.env.PROFILE_SIZE || 10000);
const browser = await chromium.launch({ executablePath, args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-precise-memory-info'] });
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(600000);
  await page.setContent('<canvas id="surface" width="1000" height="600" style="position:absolute;left:0;top:0;width:1000px;height:600px"></canvas>');
  await page.addScriptTag({ path: bundlePath });
  const session = await page.context().newCDPSession(page);
  await session.send('Performance.enable');
  await session.send('HeapProfiler.enable');

  for (const count of sizes) {
    const result = await page.evaluate(async ({ count, repeats, label }) => {
      const stat = values => {
        const sorted = [...values].sort((a, b) => a - b);
        return { median: +sorted[Math.floor((sorted.length - 1) / 2)].toFixed(3), p95: +sorted[Math.ceil(sorted.length * .95) - 1].toFixed(3) };
      };
      const time = fn => { const start = performance.now(); fn(); return performance.now() - start; };
      const canvas = document.querySelector('#surface');
      const data = { width: 1000, height: 600, objects: Array.from({ length: count }, (_, i) => ({
        type: 'rectangle', id: `item-${i}`, x: i % 1000, y: Math.floor(i / 1000) % 600, width: 1, height: 1, fill: '#369'
      })) };
      const create = () => {
        CoCreate.canvas.destroy(canvas);
        CoCreate.canvas.initElement(canvas, data);
        return canvas.canvasDocument;
      };
      let scene = create(); // Warm-up.
      const initSamples = [];
      for (let i = 0; i < repeats; i++) {
        const start = performance.now();
        scene = create();
        initSamples.push(performance.now() - start);
      }
      if (scene.querySelectorAll('rectangle').length !== count) throw new Error(`${label}: scene count mismatch`);
      for (let i = 0; i < 3; i++) scene.redraw();
      const redrawSamples = [];
      for (let i = 0; i < 25; i++) redrawSamples.push(time(() => scene.redraw()));
      const target = scene.querySelector(`#item-${count - 1}`);
      const hitSamples = [];
      for (let i = 0; i < 9; i++) hitSamples.push(time(() => scene.elementFromPoint(999.5, 599.5)));
      const frameIntervals = [];
      let previous;
      await new Promise(resolve => {
        let frame = 0;
        const tick = time => {
          if (previous !== undefined) frameIntervals.push(time - previous);
          previous = time;
          target.x += 1;
          if (++frame < 31) requestAnimationFrame(tick);
          else resolve();
        };
        requestAnimationFrame(tick);
      });
      const heapBeforeDestroy = performance.memory?.usedJSHeapSize ?? null;
      CoCreate.canvas.destroy(canvas);
      canvas.width = canvas.height = 1;
      data.objects.length = 0;
      scene = null;
      return {
        label, objects: count, repetitions: repeats,
        initializeMs: stat(initSamples), redrawMs: stat(redrawSamples),
        fullMissHitTestMs: stat(hitSamples), dragFrameIntervalMs: stat(frameIntervals),
        heapBeforeDestroyMiB: heapBeforeDestroy === null ? null : +(heapBeforeDestroy / 1024 / 1024).toFixed(1)
      };
    }, { count, repeats, label });
    await session.send('HeapProfiler.collectGarbage');
    const metrics = await session.send('Performance.getMetrics');
    const heapAfterDestroy = metrics.metrics.find(metric => metric.name === 'JSHeapUsedSize')?.value;
    console.log(JSON.stringify({ ...result, heapAfterDestroyMiB: heapAfterDestroy === undefined ? null : +(heapAfterDestroy / 1024 / 1024).toFixed(1) }));
  }

  if (sizes.includes(profileSize)) {
    await page.evaluate(count => {
      const canvas = document.querySelector('#surface');
      const objects = Array.from({ length: count }, (_, i) => ({ type: 'rectangle', x: i % 1000, y: Math.floor(i / 1000) % 600, width: 2, height: 2, fill: '#369' }));
      CoCreate.canvas.initElement(canvas, { width: 1000, height: 600, objects });
      window.__profileCanvas = canvas;
    }, profileSize);
    await session.send('Profiler.enable');
    await session.send('Profiler.start');
    await page.evaluate(() => { for (let i = 0; i < 12; i++) window.__profileCanvas.redraw(); });
    const { profile } = await session.send('Profiler.stop');
    const times = new Map();
    profile.samples.forEach((id, index) => times.set(id, (times.get(id) || 0) + (profile.timeDeltas[index] || 0)));
    const nodes = new Map(profile.nodes.map(node => [node.id, node.callFrame]));
    const hot = [...times].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([id, microseconds]) => ({
      function: nodes.get(id)?.functionName || '(anonymous)',
      url: nodes.get(id)?.url,
      line: nodes.get(id)?.lineNumber,
      sampledMs: +(microseconds / 1000).toFixed(2)
    }));
    console.log(JSON.stringify({ label, profileSize, profiledRedraws: 12, hottestRenderFunctions: hot }));
    await page.evaluate(() => { CoCreate.canvas.destroy(window.__profileCanvas); window.__profileCanvas = null; });
  }
  await session.detach();
} finally {
  await browser.close();
}
