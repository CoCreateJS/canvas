import { performance } from 'node:perf_hooks';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = process.argv[2] ? resolve(process.cwd(), process.argv[2]) : resolve(root, 'src/engine.mjs');
const { createDocument, CanvasMutationObserver } = await import(pathToFileURL(source).href);
const repeats = Number(process.env.BENCH_REPEATS || 5);
const sizes = (process.env.BENCH_SIZES || '100,1000,10000,100000').split(',').map(Number);
const round = n => Number(n.toFixed(3));
const stats = samples => {
  const sorted = [...samples].sort((a, b) => a - b);
  return { median: round(sorted[Math.floor((sorted.length - 1) / 2)]), p95: round(sorted[Math.ceil(sorted.length * 0.95) - 1]) };
};
function time(fn) {
  const start = performance.now();
  fn();
  return performance.now() - start;
}
function makeScene(count) {
  const doc = createDocument();
  for (let i = 0; i < count; i++) doc.appendChild(doc.createElement('rectangle', {
    id: `rect-${i}`, x: i * 2, y: 0, width: 1, height: 1, class: 'bench'
  }));
  return doc;
}
function nestedScene(count) {
  const doc = createDocument();
  let group = doc.createElement('group', { x: 1, y: 1, rotate: 0.01 });
  doc.appendChild(group);
  for (let depth = 0; depth < 8; depth++) {
    const child = doc.createElement('group', { x: 1, y: 1, rotate: 0.01 });
    group.appendChild(child);
    group = child;
  }
  for (let i = 0; i < count; i++) group.appendChild(doc.createElement('rectangle', {
    id: `nested-${i}`, x: i * 2, width: 1, height: 1
  }));
  return { doc, group };
}

for (const count of sizes) {
  const createSamples = [];
  let doc;
  for (let i = 0; i < repeats; i++) {
    createSamples.push(time(() => { doc = makeScene(count); }));
    if (global.gc) global.gc();
  }
  const getSamples = [], selectorSamples = [], firstSelectorSamples = [], mutationSamples = [], hitSamples = [];
  for (let i = 0; i < repeats + 1; i++) {
    const indexedId = doc.querySelector(`#rect-${count - 1}`)._id;
    const getTime = time(() => doc.getObject(indexedId));
    const selectorTime = time(() => doc.querySelectorAll('.bench'));
    const firstSelectorTime = time(() => { for (let j = 0; j < 1000; j++) doc.querySelector('#rect-0'); });
    const mutationTime = time(() => { for (let j = 0; j < 1000; j++) doc.firstElementChild.x = j; });
    const hitTime = time(() => doc.elementFromPoint(-10, -10));
    if (i) { getSamples.push(getTime); selectorSamples.push(selectorTime); firstSelectorSamples.push(firstSelectorTime / 1000); mutationSamples.push(mutationTime / 1000); hitSamples.push(hitTime); }
  }

  let nested = nestedScene(count);
  const transformSamples = [], nestedHitSamples = [];
  for (let i = 0; i < repeats + 1; i++) {
    const elapsed = time(() => nested.group.firstElementChild.getBoundingClientRect());
    if (i) transformSamples.push(elapsed);
    const hitElapsed = time(() => nested.doc.elementFromPoint(-10, -10));
    if (i) nestedHitSamples.push(hitElapsed);
  }
  const observerSamples = [];
  for (let i = 0; i < repeats + 1; i++) {
    const observer = new CanvasMutationObserver(() => {});
    observer.observe(doc, { subtree: true, attributes: true });
    const elapsed = time(() => { for (let j = 0; j < 1000; j++) doc.firstElementChild.x = j + i * 1000; });
    observer.takeRecords();
    observer.disconnect();
    if (i) observerSamples.push(elapsed / 1000);
    await Promise.resolve();
  }
  let serialization;
  const serializationSamples = [];
  for (let i = 0; i < repeats; i++) {
    const elapsed = time(() => {
      serialization = doc.toJSON();
      const restored = createDocument();
      restored.load(serialization);
      if (restored.childElementCount !== count) throw new Error('Reconstruction count mismatch');
    });
    serializationSamples.push(elapsed);
  }
  const memory = process.memoryUsage();
  console.log(JSON.stringify({
    implementation: source,
    objects: count,
    repetitions: repeats,
    createAndInitializeMs: stats(createSamples),
    objectRetrievalUs: stats(getSamples.map(x => x * 1000)),
    selectorAllMs: stats(selectorSamples),
    repeatedFirstSelectorUs: stats(firstSelectorSamples.map(x => x * 1000)),
    reactiveMutationUsEach: stats(mutationSamples.map(x => x * 1000)),
    observedMutationUsEach: stats(observerSamples.map(x => x * 1000)),
    fullMissHitTestMs: stats(hitSamples),
    nestedTransformBoundsMs: stats(transformSamples),
    nestedFullMissHitTestMs: stats(nestedHitSamples),
    serializeAndReconstructMs: stats(serializationSamples),
    heapUsedMiB: round(memory.heapUsed / 1024 / 1024),
    rssMiB: round(memory.rss / 1024 / 1024),
    browserRendering: 'measured by browser-benchmark.mjs'
  }));
  void nested;
}
