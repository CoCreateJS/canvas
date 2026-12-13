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
const bundlePath = process.env.MEMORY_BUNDLE_PATH || resolve(root, 'dist/CoCreate-canvas.min.js');
const count = Number(process.env.MEMORY_OBJECTS || 100000);
const label = process.env.MEMORY_LABEL || 'integrated-v12';
if (!existsSync(bundlePath)) throw new Error(`Canvas bundle not found: ${bundlePath}`);

const browser = await chromium.launch({ executablePath, args: ['--no-sandbox', '--disable-dev-shm-usage', '--enable-precise-memory-info'] });
try {
  const page = await browser.newPage();
  await page.setContent('<canvas id="surface" width="1000" height="600" style="width:1000px;height:600px"></canvas>');
  await page.addScriptTag({ path: bundlePath });
  const session = await page.context().newCDPSession(page);
  await session.send('Performance.enable');
  await session.send('HeapProfiler.enable');
  const heapUsedMiB = async () => {
    await session.send('HeapProfiler.collectGarbage');
    const { metrics } = await session.send('Performance.getMetrics');
    const bytes = metrics.find(metric => metric.name === 'JSHeapUsedSize')?.value;
    return bytes === undefined ? null : +(bytes / 1024 / 1024).toFixed(2);
  };
  const baselineMiB = await heapUsedMiB();
  const nodeCount = await page.evaluate(count => {
    const canvas = document.querySelector('#surface');
    const objects = Array.from({ length: count }, (_, i) => ({
      type: 'rectangle', id: `object-${i}`, x: i % 1000, y: Math.floor(i / 1000) % 600, width: 1, height: 1, fill: '#369'
    }));
    CoCreate.canvas.initElement(canvas, { width: 1000, height: 600, objects });
    return canvas.canvasDocument.childElementCount;
  }, count);
  const sceneHeapMiB = await heapUsedMiB();
  await page.evaluate(() => {
    const canvas = document.querySelector('#surface');
    CoCreate.canvas.destroy(canvas);
    canvas.width = canvas.height = 1;
  });
  const destroyedHeapMiB = await heapUsedMiB();
  console.log(JSON.stringify({
    label, objects: nodeCount, baselineHeapMiB: baselineMiB,
    heapWithSceneMiB: sceneHeapMiB,
    sceneHeapDeltaMiB: +(sceneHeapMiB - baselineMiB).toFixed(2),
    heapAfterDestroyMiB: destroyedHeapMiB,
    reclaimedMiB: +(sceneHeapMiB - destroyedHeapMiB).toFixed(2)
  }));
  await session.detach();
} finally {
  await browser.close();
}
