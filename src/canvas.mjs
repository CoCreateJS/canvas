import {createDocument, CanvasObject, register} from './engine.mjs';
export {createDocument, CanvasObject, register};
const instances=new WeakMap();
function normalize(value){const {children,objects,...props}=value;const list=children??objects??[];return {...props,children:(Array.isArray(list)?list:Object.entries(list).map(([id,n])=>({_id:id,...n}))).map(normalize)}}
function legacy(value){const {children,...props}=value;return {...props,objects:children.map(legacy)}}
function keys(path){const a=String(path).split('.');if(a.some(k=>!k||['__proto__','constructor','prototype'].includes(k)))throw Error('Invalid path');return a}
export function initElement(canvas,initial={},options={}){
 if(instances.has(canvas))return canvas;
 const source=canvas.getAttribute('canvas');const input=source?JSON.parse(source):Object.keys(initial).length?initial:canvas.getAttribute('src')?{objects:[{type:'image',src:canvas.getAttribute('src')}]}:{};
 const context=input.context??canvas.getAttribute('canvas-context')??'2d';if(context!=='2d')throw Error('Unsupported context');
 if(!canvas.getContext("2d"))throw Error("Canvas context unavailable");
 const scene=createDocument(canvas,options);let metadata={context};
 function load(value){const {children,width=canvas.width,height=canvas.height,context:kind=context,...rest}=normalize(value);if(kind!==context)throw Error('Cannot change context');if(!Number.isInteger(width)||width<0||!Number.isInteger(height)||height<0)throw Error('Invalid dimensions');scene.load({children});metadata={...rest,context};if(canvas.width!==width)canvas.width=width;if(canvas.height!==height)canvas.height=height;scene.invalidate()}
 function snapshot(){return {...metadata,width:canvas.width,height:canvas.height,...legacy(scene.toJSON())}}
 function render(value){if(value===undefined)scene.invalidate();else load(value)}
 // Live document reference; structural mutation uses the DOM-like methods.
 Object.defineProperty(render,'data',{get:()=>scene});
 function resolve(path){const a=keys(path);let target=scene;for(let i=0;i<a.length-1;i++){const k=a[i];target=k==='objects'&&target?.children?target.children:target?.[k];if(target==null)throw Error('Unknown path')}return [target,a.at(-1)]}
 try{load(input)}catch(e){scene.destroy?.();throw e}
 Object.defineProperties(canvas,{
 canvasDocument:{configurable:true,get:()=>scene},objects:{configurable:true,get:()=>scene.children},render:{configurable:true,value:render},redraw:{configurable:true,value:node=>scene.redraw(node)},getObject:{configurable:true,value:id=>scene.getObject(id)??undefined},add:{configurable:true,value:(data,parent=scene)=>parent.appendChild(scene.createElement(data.type,normalize(data)))},getValue:{configurable:true,value:path=>{let v=snapshot();if(path)for(const k of keys(path))v=v?.[k];return v}},setValue:{configurable:true,value:(value,path)=>{if(!path)return load(value);if(path==='context')throw Error('Cannot change context');if(path==='width'||path==='height'){if(!Number.isInteger(value)||value<0)throw Error('Invalid dimensions');canvas[path]=value;scene.invalidate();return}const [target,key]=resolve(path);if(target===scene||Array.isArray(target)||key==='objects'||key==='children')throw Error('Use document structural methods');target[key]=value}}
 });instances.set(canvas,scene);return canvas;
}
export function destroy(canvas){const scene=instances.get(canvas);if(!scene)return false;scene.destroy();instances.delete(canvas);for(const key of ['canvasDocument','objects','render','redraw','getObject','add','getValue','setValue'])delete canvas[key];return true}
