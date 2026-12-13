import { uuid } from '@cocreate/utils';
import { CanvasEvent, CanvasMutationObserver } from './engine.mjs';
import { initElement as initialize, createDocument as create, register, CanvasObject, destroy } from './canvas.mjs';
export * from './engine.mjs';
export { destroy };
export function createDocument(canvas, options = {}) { return create(canvas, { uuid, ...options }); }
export function initElement(canvas, initial = {}, options = {}) { return initialize(canvas, initial, { uuid, ...options }); }
export function init(root = document) { for (const canvas of root.querySelectorAll('canvas[canvas]')) initElement(canvas); }
if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => init(), { once: true });
    else init();
}
export default { init, initElement, createDocument, register, CanvasObject, CanvasEvent, CanvasMutationObserver, destroy };
