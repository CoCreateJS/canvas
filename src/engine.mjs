import { uuid as cocreateUuid } from '@cocreate/utils';

const owners = new WeakMap(), types = new Map();
const copy = x => x===undefined?undefined:JSON.parse(JSON.stringify(x));
function nativeSourceType(source){
 if(!source||typeof source!=='object')return null;
 let tag;try{tag=Object.prototype.toString.call(source)}catch{return null}
 if(tag==='[object HTMLImageElement]'||tag==='[object SVGImageElement]'||tag==='[object HTMLVideoElement]'||tag==='[object HTMLCanvasElement]'||tag==='[object OffscreenCanvas]'||tag==='[object ImageBitmap]'||tag==='[object VideoFrame]')return tag.slice(8,-1);
 return null;
}
function blobSourceType(source){
 if(!source||typeof source!=='object')return null;
 let tag;try{tag=Object.prototype.toString.call(source)}catch{return null}
 return tag==='[object File]'?'File':tag==='[object Blob]'?'Blob':null;
}
const nativeSourceReference=source=>!!(nativeSourceType(source)||blobSourceType(source));
function copyPatternValue(value,omitNativeSource=false){
 if(value&&typeof value==='object'&&value.type==='pattern'&&nativeSourceReference(value.src)){
  const {src,...serializable}=value,result=copy(serializable);delete result.src;
  if(!omitNativeSource)result.src=src;
  return result;
 }
 return copy(value);
}
const blocked = new Set(['__proto__','constructor','prototype','children','type','_id','parentElement','parentNode','ownerDocument','isConnected','nodeName','nodeType','tagName']);
const selectorCache = new Map();
function compile(selector) {
  const cached = selectorCache.get(selector);
  if (cached) return cached;
  const m = /^(\*|[\w-]+)?(?:#([\w-]+))?(?:\.([\w-]+))?(?:\[([\w-]+)(?:=["']?([^"'\]]+)["']?)?\])?$/.exec(selector);
  if (!m || !selector) throw new SyntaxError('Unsupported selector: '+selector);
  const predicate = node => (!m[1] || m[1]==='*' || node.type===m[1]) && (!m[2] || node.id===m[2]) && (!m[3] || String(node.class||'').split(/\s+/).includes(m[3])) && (!m[4] || (node.hasAttribute(m[4]) && (m[5]===undefined || node.getAttribute(m[4])===m[5])));
  if (selectorCache.size >= 128) selectorCache.delete(selectorCache.keys().next().value);
  selectorCache.set(selector, predicate);
  return predicate;
}
function matches(node, selector) { return compile(selector)(node); }
function query(root, selector, first=false) { return find(root,compile(selector),first); }
function find(root, predicate, first=false) {
 const result=[], stack=[{list:owners.get(root).list,i:0}];
 while(stack.length){const f=stack.at(-1);if(f.i===f.list.length){stack.pop();continue}const n=f.list[f.i++];if(predicate(n)){if(first)return n;result.push(n)}const list=owners.get(n).list;if(list.length)stack.push({list,i:0})}return first?null:result;
}
// Batched mutation delivery; records retain live node references and value snapshots.
const subscriptions = new WeakMap();
function notify(target, record, values) {
  const delivered = new Set();
  for(let n=target;n;n=n.parentNode) for(const [observer,options] of subscriptions.get(n)||[]) {
    if(delivered.has(observer)||n!==target&&!options.subtree||!options[record.type]) continue;
    if(record.type==='attributes'&&options.attributeFilter&&!options.attributeFilter.includes(record.attributeName)) continue;
    delivered.add(observer); observer.enqueue({...record,target,...(values?{oldValue:nativeSourceReference(values[0])?values[0]:copy(values[0]),newValue:nativeSourceReference(values[1])?values[1]:copy(values[1])}:{})});
  }
}
export class CanvasMutationObserver {
  #records=[]; #targets=new Set(); #pending=false; #callback;
  constructor(callback){if(typeof callback!=='function')throw new TypeError('Callback required');this.#callback=callback}
  observe(target,options={}){if(!owners.has(target))throw new TypeError('Expected graphical node');if(!options.attributes&&!options.childList)throw new TypeError('Select mutation types');let map=subscriptions.get(target);if(!map)subscriptions.set(target,map=new Map());map.set(this,{...options,attributeFilter:options.attributeFilter&&[...options.attributeFilter]});this.#targets.add(target)}
  disconnect(){for(const target of this.#targets)subscriptions.get(target)?.delete(this);this.#targets.clear();this.#records=[]}
  takeRecords(){return this.#records.splice(0)}
  enqueue(record){this.#records.push(record);if(!this.#pending){this.#pending=true;queueMicrotask(()=>{this.#pending=false;const records=this.takeRecords();if(records.length)this.#callback(records,this)})}}
}
function changed(node,path,before,after){notify(node,{type:'attributes',attributeName:path[0],path},[before,after])}
const listeners = new WeakMap();
function eventList(node,type){let map=listeners.get(node);if(!map)listeners.set(node,map=new Map());if(!map.has(type))map.set(type,[]);return map.get(type)}
export class CanvasEvent {
 constructor(type,options={}){this.type=String(type);this.bubbles=!!options.bubbles;this.cancelable=!!options.cancelable;this.clientX=options.clientX;this.clientY=options.clientY;this.pointerId=options.pointerId;this.button=options.button;this.buttons=options.buttons;this.defaultPrevented=false;this.target=null;this.currentTarget=null;this.eventPhase=0;this._stop=false;this._immediate=false;this._dispatching=false}
 stopPropagation(){this._stop=true} stopImmediatePropagation(){this._stop=this._immediate=true} preventDefault(){if(this.cancelable)this.defaultPrevented=true}
}
function subtree(n){const out=[n];for(let i=0;i<out.length;i++)for(const c of owners.get(out[i]).list)out.push(c);return out}
function importCanvasNode(document,node,deep){if(!owners.has(node)||!node.type)throw new TypeError('Expected Canvas node');function cloneData(item,includeChildren){const data={};for(const key of Object.keys(item)){if(key==='children')continue;data[key]=item[key]}const nativeSrc=owners.get(item).nativeSrc;if(nativeSrc)data.src=nativeSrc;if(includeChildren)data.children=owners.get(item).list.map(child=>cloneData(child,true));else data.children=[];delete data._id;return data}return document.createElement(node.type,cloneData(node,deep))}
function copyElementInput(data){const input=data||{},children=input.children??input.objects,keys=Object.keys(input);let native=false,undefinedKeys;for(const key of keys){if(key==='children'||key==='objects')continue;const value=input[key];if(key==='src'&&nativeSourceReference(value)||value&&typeof value==='object'&&value.type==='pattern'&&nativeSourceReference(value.src))native=true;if(value===undefined)(undefinedKeys||=[]).push(key)}if(!native&&(children===undefined||Array.isArray(children)&&children.length===0)){const result=copy(input);if(undefinedKeys)for(const key of undefinedKeys)result[key]=undefined;return result}const result={};for(const key of keys){if(key==='children'||key==='objects')continue;const value=input[key];result[key]=key==='src'&&nativeSourceReference(value)?value:value&&typeof value==='object'&&value.type==='pattern'&&nativeSourceReference(value.src)?copyPatternValue(value):copy(value)}if(Array.isArray(children))result.children=children.map(child=>copyElementInput(child));return result}
function pathKeys(path){const keys=String(path).split('.');if(keys.some(k=>!k||['__proto__','constructor','prototype'].includes(k)))throw new Error('Invalid path');return keys}
const tree = {
 get childNodes(){return this.children}, get firstChild(){return this.firstElementChild}, get lastChild(){return this.lastElementChild},
 hasChildNodes(){return this.childElementCount>0},
 contains(node){for(let n=node;owners.has(n);n=n.parentNode)if(n===this)return true;return false},

 addEventListener(type,fn,options={}){if(typeof fn!=='function'&&typeof fn?.handleEvent!=='function')return;const capture=typeof options==='boolean'?options:!!options.capture;const list=eventList(this,type);if(!list.some(l=>l.fn===fn&&l.capture===capture))list.push({fn,capture,once:!!options.once})},
 removeEventListener(type,fn,options={}){const capture=typeof options==='boolean'?options:!!options.capture;const list=eventList(this,type),i=list.findIndex(l=>l.fn===fn&&l.capture===capture);if(i>=0)list.splice(i,1)},
 dispatchEvent(e){if(!(e instanceof CanvasEvent)||e._dispatching)throw new TypeError('Expected an idle CanvasEvent');const path=[];for(let p=this.parentNode;p;p=p.parentNode)path.push(p);e.target=this;e._dispatching=true;e._stop=e._immediate=false;const invoke=(n,capture,phase)=>{e.currentTarget=n;e.eventPhase=phase;const list=eventList(n,e.type);for(const l of [...list]){if(e._immediate)break;if(l.capture!==capture||!list.includes(l))continue;if(l.once)n.removeEventListener(e.type,l.fn,l.capture);if(typeof l.fn==='function')l.fn.call(n,e);else l.fn.handleEvent(e)}};try{for(const n of [...path].reverse()){if(e._stop)break;invoke(n,true,1)}if(!e._stop){invoke(this,true,2);if(!e._immediate)invoke(this,false,2)}if(e.bubbles)for(const n of path){if(e._stop)break;invoke(n,false,3)}}finally{e.currentTarget=null;e.eventPhase=0;e._dispatching=false}return !e.defaultPrevented},
 get childElementCount(){return owners.get(this).list.length}, get firstElementChild(){return owners.get(this).list[0]||null}, get lastElementChild(){return owners.get(this).list.at(-1)||null},
 querySelectorAll(s){return query(this,s)}, querySelector(s){return query(this,s,true)},
 appendChild(n){return this.insertBefore(n,null)},
 insertBefore(n,ref){const state=owners.get(this), child=owners.get(n);if(!child||child.root!==state.root)throw new TypeError('Foreign node');if(ref!==null&&!state.list.includes(ref))throw new Error('Not a child');for(let p=this;p;p=p.parentNode)if(p===n)throw new Error('Cycle');if(n===ref)return n;const connected=this.isConnected, ids=owners.get(state.root).ids, nodes=subtree(n);if(connected){const seen=new Set();for(const item of nodes){if(seen.has(item._id)||ids.has(item._id)&&ids.get(item._id)!==item)throw new Error('Duplicate internal ID');seen.add(item._id)}}n.remove();const list=state.list;list.splice(ref===null?list.length:list.indexOf(ref),0,n);child.parent=this;if(connected)for(const item of nodes)ids.set(item._id,item);notify(this,{type:"childList",addedNodes:[n],removedNodes:[],previousSibling:n.previousElementSibling,nextSibling:n.nextElementSibling});state.root.invalidate();return n;},
 removeChild(n){if(n.parentNode!==this)throw new Error('Not a child');n.remove();return n;}
};
export const CanvasObject = Object.create(tree,Object.getOwnPropertyDescriptors({
 draw(c){if(!this.buildPath)return;c.beginPath();this.buildPath(c);paint(c,this)},
 containsPoint(x,y,c){if(c&&this.buildPath){c.save();try{c.beginPath();this.buildPath(c);if(hasFill(this)&&c.isPointInPath(x,y,this.fillRule||'nonzero'))return true;if(hasStroke(this)){c.lineWidth=num(this.strokeWidth,1);c.lineCap=this.lineCap||'butt';c.lineJoin=this.lineJoin||'miter';c.miterLimit=num(this.miterLimit,10);c.lineDashOffset=num(this.lineDashOffset);if(this.lineDash)c.setLineDash(this.lineDash);return c.isPointInStroke(x,y)}return false}finally{c.restore()}}const b=this.localBounds?.(c);return !!b&&x>=Math.min(b[0],b[2])&&x<=Math.max(b[0],b[2])&&y>=Math.min(b[1],b[3])&&y<=Math.max(b[1],b[3])},
 get nextSibling(){return this.nextElementSibling},get previousSibling(){return this.previousElementSibling},
 getValue(path){let value=this.toJSON();if(path!==undefined){const keys=pathKeys(path);if(keys.length===1&&keys[0]==='src'&&owners.get(this).nativeSrc)return this.src;let parent=this;for(const key of keys.slice(0,-1))parent=parent?.[key];if(keys.at(-1)==='src'&&parent?.type==='pattern'&&nativeSourceReference(parent.src))return parent.src;for(const key of keys)value=value?.[key]}return copy(value)},
 setValue(value,path){if(path===undefined)throw new TypeError('Property path required');const keys=pathKeys(path);let target=this;for(let i=0;i<keys.length-1;i++){if(!Object.hasOwn(target,keys[i])||!target[keys[i]]||typeof target[keys[i]]!=='object')throw new Error('Unknown path');target=target[keys[i]]}target[keys.at(-1)]=value},
 get source(){const state=owners.get(this);if(!state?.resolveSource)return null;const resolved=state.resolveSource(this.src,this.type==='video'?'video':'image');if(!resolved)return null;if(Object.hasOwn(resolved,'image')&&Object.hasOwn(resolved,'status'))return resolved.status==='failed'||resolved.status==='destroyed'?null:resolved.image;return resolved},
 get ownerDocument(){return owners.get(this).root},get parentNode(){return owners.get(this).parent||null},get nodeType(){return 1},get nodeName(){return this.type},get tagName(){return this.type},
 get children(){return Object.freeze([...owners.get(this).list])},get parentElement(){const p=this.parentNode;return p?.nodeType===1?p:null},
 get nextElementSibling(){const p=this.parentNode;return (p&&owners.get(p).list[owners.get(p).list.indexOf(this)+1])||null},get previousElementSibling(){const p=this.parentNode;return (p&&owners.get(p).list[owners.get(p).list.indexOf(this)-1])||null},
 get isConnected(){return this.getRootNode()===owners.get(this).root},getRootNode(){let n=this;while(n.parentNode)n=n.parentNode;return n},
 remove(){const s=owners.get(this);if(s.parent){const a=owners.get(s.parent).list;const parent=s.parent,previousSibling=this.previousElementSibling,nextSibling=this.nextElementSibling;if(this.isConnected)for(const item of subtree(this))owners.get(s.root).ids.delete(item._id);a.splice(a.indexOf(this),1);s.parent=null;notify(parent,{type:"childList",addedNodes:[],removedNodes:[this],previousSibling,nextSibling});s.root.invalidate()}},
 cloneNode(deep=false){return owners.get(this).root.importNode(this,deep)},
 matches(s){return matches(this,s)},closest(s){for(let n=this;n&&n.type;n=n.parentElement)if(n.matches(s))return n;return null},
 hasAttribute(k){return k==='src'&&!!owners.get(this).nativeSrc||Object.hasOwn(this,k)},getAttribute(k){return this.hasAttribute(k)?String(this[k]):null},setAttribute(k,v){if(blocked.has(k)||k in CanvasObject)throw new Error('Reserved property');this[k]=String(v)},removeAttribute(k){if(blocked.has(k)||k in CanvasObject)throw new Error('Reserved property');delete this[k]},
 toJSON(){return {...Object.fromEntries(Object.keys(this).map(k=>{const value=this[k];return [k,value&&typeof value==='object'&&value.type==='pattern'&&nativeSourceReference(value.src)?copyPatternValue(value,true):copy(value)]})),children:owners.get(this).list.map(n=>n.toJSON())}},
 getBoundingClientRect(){return owners.get(this).root.bounds(this)}
}));
export function register(type,definition){if(typeof type!=="string"||!type||types.has(type))throw new Error("Invalid or duplicate type");const prototype=Object.create(CanvasObject,Object.getOwnPropertyDescriptors(definition));types.set(type,prototype);return prototype}
const num=(v,d=0)=>Number(v??d);
function graphicalSource(value){return value&&value.image?value.image:value}
function graphicalDimensions(source){
 const type=nativeSourceType(source);
 try{
  if(type==='HTMLImageElement')return [Number(source.naturalWidth)||0,Number(source.naturalHeight)||0];
  if(type==='SVGImageElement')return [Number(source.width?.baseVal?.value)||0,Number(source.height?.baseVal?.value)||0];
  if(type==='HTMLVideoElement')return [Number(source.videoWidth)||0,Number(source.videoHeight)||0];
  if(type==='HTMLCanvasElement'||type==='OffscreenCanvas'||type==='ImageBitmap')return [Number(source.width)||0,Number(source.height)||0];
  if(type==='VideoFrame')return [Number(source.displayWidth)||0,Number(source.displayHeight)||0];
 }catch{}
 return [0,0];
}
function isDrawable(value){
 const source=graphicalSource(value);
 if(value?.image&&value.status!=='loaded')return false;
 const type=nativeSourceType(source),[width,height]=graphicalDimensions(source);
 if(type==='HTMLImageElement')return !!source.complete&&width>0&&height>0;
 if(type==='HTMLVideoElement')return source.readyState>=2&&width>0&&height>0;
 return !!type&&width>0&&height>0;
}
function drawGraphicalSource(context,node,runtime,type){
 const value=runtime.source(node.src,type),source=graphicalSource(value);
 if(!isDrawable(value))return;
 const [intrinsicWidth,intrinsicHeight]=graphicalDimensions(source),crop=node.crop;
 const sourceWidth=num(crop?.width,intrinsicWidth),sourceHeight=num(crop?.height,intrinsicHeight);
 const width=num(node.width,crop?.width??intrinsicWidth),height=num(node.height,crop?.height??intrinsicHeight);
 if(!(width>0&&height>0&&sourceWidth>0&&sourceHeight>0))return;
 if(crop)context.drawImage(source,num(crop.x),num(crop.y),sourceWidth,sourceHeight,0,0,width,height);
 else context.drawImage(source,0,0,width,height);
}
function graphicalBounds(node,runtime,type){
 const source=graphicalSource(runtime?.source(node.src,type)),[intrinsicWidth,intrinsicHeight]=graphicalDimensions(source),crop=node.crop;
 return [0,0,num(node.width,crop?.width??intrinsicWidth),num(node.height,crop?.height??intrinsicHeight)];
}
const degreesToRadians=Math.PI/180;
function applyTransform(ctx,node){const x=num(node.x),y=num(node.y);if(x||y)ctx.translate(x,y);const angle=num(node.rotate);if(angle)ctx.rotate(angle*degreesToRadians);const scaleX=num(node.scaleX,1),scaleY=num(node.scaleY,1);if(scaleX!==1||scaleY!==1)ctx.scale(scaleX,scaleY)}
function hasFill(n){return n.fill!==null&&(n.fill!==undefined||n.fillable!==false&&n.stroke==null&&n.strokeStyle==null)}
function hasStroke(n){return n.stroke!=null||n.strokeStyle!=null||n.stroke===undefined&&n.defaultStroke}
function paint(c,n){if(hasFill(n))c.fill(n.fillRule||'nonzero');if(hasStroke(n))c.stroke()}
function pointsBounds(points){if(!Array.isArray(points)||!points.length)return [0,0,0,0];const xs=[],ys=[];for(const p of points)if(Array.isArray(p)&&p.length>=2&&Number.isFinite(+p[0])&&Number.isFinite(+p[1])){xs.push(+p[0]);ys.push(+p[1])}return xs.length?[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)]:[0,0,0,0]}
function segmentHit(x,y,x1,y1,x2,y2,r){const dx=x2-x1,dy=y2-y1,t=Math.max(0,Math.min(1,((x-x1)*dx+(y-y1)*dy)/(dx*dx+dy*dy||1))),px=x1+t*dx,py=y1+t*dy;return (x-px)**2+(y-py)**2<=r*r}
function polylineHit(x,y,points,r){for(let i=1;i<(points||[]).length;i++)if(segmentHit(x,y,+points[i-1][0],+points[i-1][1],+points[i][0],+points[i][1],r))return true;return false}
function polygonHit(x,y,points){let hit=false;for(let i=0,j=(points||[]).length-1;i<(points||[]).length;j=i++){const [xi,yi]=points[i],[xj,yj]=points[j];if((yi>y)!==(yj>y)&&x<(xj-xi)*(y-yi)/(yj-yi)+xi)hit=!hit}return hit}
const pathMethods=new Set(['moveTo','lineTo','quadraticCurveTo','bezierCurveTo','arc','arcTo','ellipse','rect','roundRect','closePath']);
function buildCommands(c,commands=[]){for(const command of commands){if(!Array.isArray(command)||!pathMethods.has(command[0])||typeof c[command[0]]!=='function')throw new TypeError('Invalid path command');c[command[0]](...command.slice(1))}}
function commandBounds(commands=[]){const points=[];for(const a of commands){if(!Array.isArray(a))continue;const op=a[0],v=a.slice(1).map(Number);if(op==='moveTo'||op==='lineTo')points.push([v[0],v[1]]);else if(op==='quadraticCurveTo')points.push([v[0],v[1]],[v[2],v[3]]);else if(op==='bezierCurveTo')points.push([v[0],v[1]],[v[2],v[3]],[v[4],v[5]]);else if(op==='rect'||op==='roundRect'){const [x,y,w,h]=v;points.push([x,y],[x+w,y+h])}else if(op==='arc'){const [x,y,r]=v;points.push([x-Math.abs(r),y-Math.abs(r)],[x+Math.abs(r),y+Math.abs(r)])}else if(op==='ellipse'){const [x,y,rx,ry,angle=0]=v,w=Math.hypot(rx*Math.cos(angle),ry*Math.sin(angle)),h=Math.hypot(rx*Math.sin(angle),ry*Math.cos(angle));points.push([x-w,y-h],[x+w,y+h])}else if(op==='arcTo'){const [x1,y1,x2,y2,r]=v,p=Math.abs(r);points.push([x1-p,y1-p],[x1+p,y1+p],[x2-p,y2-p],[x2+p,y2+p])}}return pointsBounds(points)}
function gradient(c,value,runtime){if(!value||typeof value!=='object')return value;if(value.type==='pattern'){const src=value.src,type=nativeSourceType(src)==='HTMLVideoElement'||typeof src==='string'&&src.startsWith('url:')||blobSourceType(src)&&String(src.type||'').startsWith('video/')?'video':'image',resolved=runtime.source(src,type),image=graphicalSource(resolved);let pattern=null;if(isDrawable(resolved))try{pattern=c.createPattern(image,value.repetition||'repeat')}catch{}if(pattern&&value.transform)pattern.setTransform(Object.fromEntries(['a','b','c','d','e','f'].map((k,i)=>[k,num(value.transform[i],[1,0,0,1,0,0][i])])));return pattern||'rgba(0,0,0,0)'}let g;switch(value.type){case'linear-gradient':g=c.createLinearGradient(num(value.x0),num(value.y0),num(value.x1),num(value.y1));break;case'radial-gradient':g=c.createRadialGradient(num(value.x0),num(value.y0),num(value.r0),num(value.x1),num(value.y1),num(value.r1));break;case'conic-gradient':g=c.createConicGradient(num(value.angle),num(value.x),num(value.y));break;default:return value}for(const stop of value.stops||[])g.addColorStop(num(stop[0]),String(stop[1]));return g}
const simpleRectangleKeys=new Set(['type','_id','id','class','x','y','width','height','fill']);
function drawSimpleRectangle(ctx,node,topLevel,state){if(!topLevel||node.type!=='rectangle'||typeof node.fill!=='string'||state.list.length||node.hidden||node.stroke!=null||node.strokeStyle!=null||node.rotate||num(node.scaleX,1)!==1||num(node.scaleY,1)!==1)return false;for(const key of Object.keys(node))if(!simpleRectangleKeys.has(key))return false;const x=num(node.x),y=num(node.y),width=num(node.width),height=num(node.height),fillStyle=ctx.fillStyle;ctx.beginPath();ctx.rect(x,y,width,height);ctx.fillStyle=node.fill;ctx.fillRect(x,y,width,height);ctx.fillStyle=fillStyle;return true}
function applyNodeState(ctx,node,runtime,properties){const state=owners.get(node);applyTransform(ctx,node);for(const k of Object.keys(node)){if(k==='lineDash'){if(Array.isArray(node[k]))ctx.setLineDash(node[k]);continue}const p=Object.hasOwn(mappings,k)?mappings[k]:k;if(!properties.has(p)||node[k]==null)continue;if(p==='globalAlpha')ctx.globalAlpha*=num(node[k],1);else if(p==='fillStyle'||p==='strokeStyle')ctx[p]=gradient(ctx,node[k],runtime);else ctx[p]=node[k]}const clip=state.clipPath;if(clip){ctx.beginPath();buildCommands(ctx,clip.commands||clip);ctx.clip(clip.fillRule||'nonzero')}}
function renderNode(ctx,node,runtime,properties,topLevel=false){const state=owners.get(node);if(node.hidden||drawSimpleRectangle(ctx,node,topLevel,state))return;ctx.save();try{applyNodeState(ctx,node,runtime,properties);node.draw?.(ctx,runtime);for(const child of state.list)renderNode(ctx,child,runtime,properties)}finally{ctx.restore()}}
register('rectangle',{boundsHitTest:true,buildPath(c){c.rect(0,0,num(this.width),num(this.height))},localBounds(){const w=num(this.width),h=num(this.height);return [Math.min(0,w),Math.min(0,h),Math.max(0,w),Math.max(0,h)]}});
register('circle',{buildPath(c){c.arc(0,0,Math.abs(num(this.radius)),0,Math.PI*2)},containsPoint(x,y,c){const r=Math.abs(num(this.radius)),inside=x*x+y*y<=r*r;if(inside&&hasFill(this))return true;return hasStroke(this)&&c?CanvasObject.containsPoint.call(this,x,y,c):false},localBounds(){const r=Math.abs(num(this.radius));return [-r,-r,r,r]}});
register('ellipse',{buildPath(c){c.ellipse(num(this.centerX),num(this.centerY),Math.abs(num(this.radiusX)),Math.abs(num(this.radiusY)),num(this.rotation),0,Math.PI*2)},containsPoint(x,y,c){const dx=x-num(this.centerX),dy=y-num(this.centerY),a=num(this.rotation),u=dx*Math.cos(a)+dy*Math.sin(a),v=-dx*Math.sin(a)+dy*Math.cos(a),rx=num(this.radiusX),ry=num(this.radiusY),inside=rx!==0&&ry!==0&&(u/rx)**2+(v/ry)**2<=1;if(inside&&hasFill(this))return true;return hasStroke(this)&&c?CanvasObject.containsPoint.call(this,x,y,c):false},localBounds(){const rx=Math.abs(num(this.radiusX)),ry=Math.abs(num(this.radiusY)),a=num(this.rotation),x=num(this.centerX),y=num(this.centerY),w=Math.hypot(rx*Math.cos(a),ry*Math.sin(a)),h=Math.hypot(rx*Math.sin(a),ry*Math.cos(a));return [x-w,y-h,x+w,y+h]}});
register('line',{fillable:false,defaultStroke:true,buildPath(c){c.moveTo(num(this.x1),num(this.y1));c.lineTo(num(this.x2),num(this.y2))},containsPoint(x,y,c){return c?CanvasObject.containsPoint.call(this,x,y,c):segmentHit(x,y,num(this.x1),num(this.y1),num(this.x2),num(this.y2),num(this.strokeWidth,1)/2)},localBounds(){const [x1,y1,x2,y2]=[num(this.x1),num(this.y1),num(this.x2),num(this.y2)];return [Math.min(x1,x2),Math.min(y1,y2),Math.max(x1,x2),Math.max(y1,y2)]}});
register('polyline',{fillable:false,defaultStroke:true,buildPath(c){const p=this.points||[];if(!p.length)return;c.moveTo(num(p[0][0]),num(p[0][1]));for(let i=1;i<p.length;i++)c.lineTo(num(p[i][0]),num(p[i][1]))},containsPoint(x,y,c){return c?CanvasObject.containsPoint.call(this,x,y,c):polylineHit(x,y,this.points,num(this.strokeWidth,1)/2)},localBounds(){return pointsBounds(this.points)}});
register('polygon',{buildPath(c){const p=this.points||[];if(!p.length)return;c.moveTo(num(p[0][0]),num(p[0][1]));for(let i=1;i<p.length;i++)c.lineTo(num(p[i][0]),num(p[i][1]));c.closePath()},containsPoint(x,y,c){return c?CanvasObject.containsPoint.call(this,x,y,c):polygonHit(x,y,this.points)||polylineHit(x,y,[...(this.points||[]),this.points?.[0]],num(this.strokeWidth,1)/2)},localBounds(){return pointsBounds(this.points)}});
register('path',{buildPath(c){buildCommands(c,this.commands)},localBounds(){return commandBounds(this.commands)}});
register('text',{boundsHitTest:true,fillable:false,draw(c){c.font=this.font||'16px sans-serif';const a=[String(this.text??''),0,0];if(this.maxWidth!=null)a.push(num(this.maxWidth));if(this.fill!==null)c.fillText(...a);if(this.stroke!=null||this.strokeStyle!=null)c.strokeText(...a)},localBounds(c){if(!c)return [0,-16,String(this.text||'').length*8,0];c.save();c.font=this.font||'16px sans-serif';const m=c.measureText(this.text||'');c.restore();return [-m.actualBoundingBoxLeft,-m.actualBoundingBoxAscent,m.actualBoundingBoxRight,m.actualBoundingBoxDescent]}});
register('group',{});
register('image',{boundsHitTest:true,draw(c,runtime){drawGraphicalSource(c,this,runtime,'image')},localBounds(c,runtime){return graphicalBounds(this,runtime,'image')}});
register('video',{boundsHitTest:true,draw(c,runtime){drawGraphicalSource(c,this,runtime,'video')},localBounds(c,runtime){return graphicalBounds(this,runtime,'video')}});
const mappings={fill:'fillStyle',stroke:'strokeStyle',opacity:'globalAlpha',strokeWidth:'lineWidth',blend:'globalCompositeOperation'};
const mul=(a,b)=>[a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]];
function matrix(n){const r=num(n.rotate)*Math.PI/180,c=Math.cos(r),s=Math.sin(r),x=num(n.scaleX,1),y=num(n.scaleY,1);return [c*x,s*x,-s*y,c*y,num(n.x),num(n.y)]}
function world(n){let m=[1,0,0,1,0,0];const chain=[];for(let p=n;p?.type;p=p.parentNode)chain.unshift(p);for(const p of chain)m=mul(m,matrix(p));return m}
function inversePoint(m,x,y){const det=m[0]*m[3]-m[1]*m[2];if(!det)return null;x-=m[4];y-=m[5];return [(m[3]*x-m[2]*y)/det,(-m[1]*x+m[0]*y)/det]}
export function createDocument(canvas=null,{uuid=cocreateUuid}={}){const ctx=canvas?.getContext('2d');let pending=null,destroyed=false;const images=new Map(),blobResources=new WeakMap(),properties=new Set(),noClips=[];let renderEpoch=0,renderTarget,pendingTarget,pendingFull=false;if(ctx)for(let p=Object.getPrototypeOf(ctx);p&&p!==Object.prototype;p=Object.getPrototypeOf(p))for(const k of Object.getOwnPropertyNames(p))if(Object.getOwnPropertyDescriptor(p,k)?.set)properties.add(k);function resolveSource(src,type='image'){
 if(nativeSourceType(src))return src;
 const touch=resource=>{if(resource.status==='pending'){resource.renderEpoch=renderEpoch;resource.renderTarget=renderTarget}return resource};
 let objectURL=null,blobSource,blobMap;
 if(blobSourceType(src)){
  if(!ctx||destroyed)return null;
  blobSource=src;
  blobMap=blobResources.get(src);
  if(blobMap?.has(type))return touch(blobMap.get(type));
  const api=canvas.ownerDocument?.defaultView?.URL||globalThis.URL;
  try{objectURL={api,url:api.createObjectURL(src),revoked:false}}catch{return null}
  src=objectURL.url;
 }
 if(typeof src!=='string'||!src)return null;
 if(src.startsWith('selector:')){
  const selector=src.slice(9);
  if(!selector.trim())return null;
  try{return canvas?.ownerDocument?.querySelector(selector)||null}catch{return null}
 }
 let url=src;
 if(type==='video'){
  if(objectURL)url=objectURL.url;
  else if(src.startsWith('url:'))url=src.slice(4);
  else {try{return canvas?.ownerDocument?.querySelector(src)||null}catch{return null}}
  if(!url.trim())return null;
 }
 if(!ctx||destroyed){if(objectURL)try{objectURL.api.revokeObjectURL(objectURL.url)}catch{}return null}
 const key=type+'\0'+url;
 if(images.has(key)){
  const cached=images.get(key);
  if(objectURL)try{objectURL.api.revokeObjectURL(objectURL.url)}catch{}
  return touch(cached);
 }
 let image;try{image=type==='video'?canvas.ownerDocument.createElement('video'):new Image()}catch{if(objectURL){objectURL.revoked=true;try{objectURL.api.revokeObjectURL(objectURL.url)}catch{}}return null}
 let resolve;
 const resource={kind:type,image,status:'pending',renderEpoch,renderTarget,ready:new Promise(r=>resolve=r),cleanup:null,objectURL,settle(status){
  if(resource.status!=='pending')return false;
  resource.status=status;resource.renderTarget=undefined;resource.renderEpoch=0;
  resource.cleanup?.();resource.cleanup=null;resolve(status);return true
 }};
 const active=()=>!destroyed&&images.get(key)===resource;
 images.set(key,resource);
 if(objectURL){if(!blobMap)blobResources.set(blobSource,blobMap=new Map());blobMap.set(type,resource)}
 if(type==='video'){
  const settle=(status)=>{
   const target=resource.renderTarget,epoch=resource.renderEpoch;
   if(resource.settle(status)&&epoch===renderEpoch)root.invalidate(target);
  };
  const loaded=()=>settle(active()?'loaded':'destroyed');
  const failed=()=>settle(active()?'failed':'destroyed');
  image.addEventListener('loadeddata',loaded);
  image.addEventListener('error',failed);
  image.addEventListener('abort',failed);
  resource.cleanup=()=>{
   image.removeEventListener('loadeddata',loaded);
   image.removeEventListener('error',failed);
   image.removeEventListener('abort',failed);
  };
  image.preload='auto';
  try{image.src=url;image.load()}catch{resource.settle('failed')}
 }else{
  image.onload=()=>{
   if(!active()){resource.settle('destroyed');return}
   Promise.resolve().then(()=>typeof image.decode==='function'?image.decode():undefined).then(()=>{
    if(!active()){resource.settle('destroyed');return}
    const target=resource.renderTarget,epoch=resource.renderEpoch;
    if(resource.settle('loaded')&&epoch===renderEpoch)root.invalidate(target)
   }).catch(()=>resource.settle(active()?'failed':'destroyed'))
  };
  image.onerror=()=>resource.settle(active()?'failed':'destroyed');
  try{image.src=url}catch{resource.settle('failed')}
 }
 return resource
}const runtime={source:resolveSource};
const root=Object.create(tree);owners.set(root,{root,list:[],ids:new Map()});async function waitForResources(){if(!ctx)return;while(!destroyed){if(pending!==null)root.redraw(pendingFull?undefined:pendingTarget);const resources=[...images.values()];if(!resources.length)return;await Promise.all(resources.map(resource=>resource.ready));if(pending===null&&[...images.values()].every(resource=>resource.status!=='pending'))return}}function surfaceRect(){const rect=canvas?.getBoundingClientRect();if(!rect)return null;const style=canvas.ownerDocument?.defaultView?.getComputedStyle(canvas),scaleX=canvas.offsetWidth?rect.width/canvas.offsetWidth:1,scaleY=canvas.offsetHeight?rect.height/canvas.offsetHeight:1,paddingLeft=parseFloat(style?.paddingLeft)||0,paddingRight=parseFloat(style?.paddingRight)||0,paddingTop=parseFloat(style?.paddingTop)||0,paddingBottom=parseFloat(style?.paddingBottom)||0;return {left:rect.left+(canvas.clientLeft+paddingLeft)*scaleX,top:rect.top+(canvas.clientTop+paddingTop)*scaleY,width:Math.max(0,canvas.clientWidth-paddingLeft-paddingRight)*scaleX,height:Math.max(0,canvas.clientHeight-paddingTop-paddingBottom)*scaleY}}Object.assign(root,{
 get ownerDocument(){return null},get parentNode(){return null},get parentElement(){return null},get surface(){return canvas}, nodeType:9, nodeName:"#document", getRootNode(){return this}, get isConnected(){return true}, getElementById(id){return find(this,n=>n.id===id,true)}, getObject(id){return owners.get(this).ids.get(id)||null},
 importNode(node,deep=false){return importCanvasNode(this,node,deep)},
 createElement(type,data={}){
  if(!types.has(type))throw new Error('Unknown type '+type);
  const input=copyElementInput(data),{children,type:storedType,...props}=input;
  for(const k of Object.keys(props))if(k!=='_id'&&(blocked.has(k)||k in types.get(type)))throw new Error('Reserved property '+k);
  if(props._id!==undefined&&(typeof props._id!=="string"||!props._id))throw new TypeError("Invalid internal ID");
  const nativeSrc=nativeSourceReference(props.src)?props.src:undefined;
  if(nativeSrc)delete props.src;
  const raw=Object.assign(Object.create(types.get(type)),props,{type,_id:props._id||uuid()}),cache=new WeakMap();
  function current(path,target){let v=raw;for(const k of path)v=v?.[k];return v===target}
  function nested(v,path){if(nativeSourceReference(v))return v;if(!v||typeof v!=="object")return v;if(cache.has(v))return cache.get(v);const p=new Proxy(v,{get(t,k){return nested(Reflect.get(t,k),[...path,k])},set(t,k,v){if(blocked.has(k))throw Error('Reserved property');const before=t[k],after=t?.type==='pattern'&&k==='src'&&nativeSourceReference(v)?v:v&&typeof v==='object'&&v.type==='pattern'&&nativeSourceReference(v.src)?copyPatternValue(v):copy(v),ok=Reflect.set(t,k,after);if(ok&&current(path,t)&&!Object.is(before,after)){changed(node,[...path,k],before,after);if(node.isConnected)root.invalidate()}return ok},defineProperty(){throw new TypeError("Use property assignment")},setPrototypeOf(){throw new TypeError("Protected value")},preventExtensions(){throw new TypeError("Protected value")},deleteProperty(t,k){if(blocked.has(k))throw Error("Reserved property");const before=t[k],exists=Object.hasOwn(t,k),ok=Reflect.deleteProperty(t,k);if(ok&&exists&&current(path,t)){changed(node,[...path,k],before,undefined);if(node.isConnected)root.invalidate()}return ok}});cache.set(v,p);return p}
  const state={root,list:[],parent:null,boundsHit:!!types.get(type).boundsHitTest,hasStroke:hasStroke(raw),clipPath:raw.clipPath,nativeSrc};
  const node=new Proxy(raw,{get(t,k,r){if(k==='src'&&state.nativeSrc)return state.nativeSrc;const v=Reflect.get(t,k,r);return Object.hasOwn(t,k)?nested(v,[k]):v},set(t,k,v){if(blocked.has(k)||k in types.get(type))throw new Error('Reserved property');const before=k==='src'&&state.nativeSrc?state.nativeSrc:t[k];let after,ok;if(k==='src'&&nativeSourceReference(v)){state.nativeSrc=v;delete t.src;after=v;ok=true}else{if(k==='src')state.nativeSrc=undefined;after=v&&typeof v==='object'&&v.type==='pattern'&&nativeSourceReference(v.src)?copyPatternValue(v):copy(v);ok=Reflect.set(t,k,after)}if(ok&&!Object.is(before,after)){if(k==='stroke'||k==='strokeStyle')state.hasStroke=hasStroke(raw);if(k==='clipPath')state.clipPath=after;changed(node,[k],before,after);if(node.isConnected)root.invalidate()}return ok},defineProperty(){throw new TypeError("Use property assignment")},setPrototypeOf(){throw new TypeError("Protected node")},preventExtensions(){throw new TypeError("Protected node")},deleteProperty(t,k){if(blocked.has(k)||k in types.get(type))throw new Error('Reserved property');const before=k==='src'&&state.nativeSrc?state.nativeSrc:t[k],exists=k==='src'?!!state.nativeSrc||Object.hasOwn(t,k):Object.hasOwn(t,k);if(k==='src')state.nativeSrc=undefined;const ok=Reflect.deleteProperty(t,k);if(ok&&exists){if(k==='stroke'||k==='strokeStyle')state.hasStroke=hasStroke(raw);if(k==='clipPath')state.clipPath=undefined;changed(node,[k],before,undefined);if(node.isConnected)root.invalidate()}return ok}});
  state.resolveSource=resolveSource;
  owners.set(node,state);
  for(const c of children||[])node.appendChild(root.createElement(c.type,c));
  return node
 },
 elementsFromPoint(x,y,first=false){const r=surfaceRect();if(r){if(!r.width||!r.height||x<r.left||x>r.left+r.width||y<r.top||y>r.top+r.height)return [];x=(x-r.left)*canvas.width/r.width;y=(y-r.top)*canvas.height/r.height}const hits=[];function insideClips(clips){if(!ctx)return true;for(const clip of clips){const p=inversePoint(clip.matrix,x,y);if(!p)return false;ctx.save();try{ctx.beginPath();buildCommands(ctx,clip.commands);if(!ctx.isPointInPath(...p,clip.fillRule||'nonzero'))return false}finally{ctx.restore()}}return true}function visit(n,parentMatrix,clips=noClips){const state=owners.get(n);if(n.hidden||n.pointerEvents==='none')return;const m=mul(parentMatrix,matrix(n));if(clips.length&&!insideClips(clips))return;let childClips=clips;const clipPath=state.clipPath;if(clipPath){const clip={matrix:m,commands:clipPath.commands||clipPath,fillRule:clipPath.fillRule};childClips=[...clips,clip];if(ctx&&!insideClips(childClips))return}const list=state.list;for(let i=list.length-1;i>=0;i--){visit(list[i],m,childClips);if(first&&hits.length)return}const p=inversePoint(m,x,y),b=n.localBounds?.(ctx,runtime);if(p&&b){const boundsHit=state.boundsHit,inside=p[0]>=Math.min(b[0],b[2])&&p[0]<=Math.max(b[0],b[2])&&p[1]>=Math.min(b[1],b[3])&&p[1]<=Math.max(b[1],b[3]);let hit=inside&&(n.type!=='rectangle'||hasFill(n));if(boundsHit&&!hit&&ctx&&n.buildPath&&state.hasStroke){const pad=Object.hasOwn(n,'strokeWidth')?num(n.strokeWidth,1)/2:1,near=p[0]>=Math.min(b[0],b[2])-pad&&p[0]<=Math.max(b[0],b[2])+pad&&p[1]>=Math.min(b[1],b[3])-pad&&p[1]<=Math.max(b[1],b[3])+pad;if(near&&hasStroke(n))hit=CanvasObject.containsPoint.call(n,...p,ctx,runtime,b)}else if(!boundsHit&&n.containsPoint)hit=n.containsPoint(...p,ctx,runtime,b);if(hit)hits.push(n)}}const list=owners.get(root).list;for(let i=list.length-1;i>=0;i--){visit(list[i],[1,0,0,1,0,0]);if(first&&hits.length)break}return hits},
 elementFromPoint(x,y){return this.elementsFromPoint(x,y,true)[0]||null},
 invalidate(target){if(!ctx||destroyed)return;if(pending===null){pendingTarget=target;pendingFull=target===undefined;pending=requestAnimationFrame(()=>{const drawTarget=pendingFull?undefined:pendingTarget;pending=null;pendingTarget=undefined;pendingFull=false;root.redraw(drawTarget)});return}if(target===undefined){pendingTarget=undefined;pendingFull=true}else if(!pendingFull)pendingTarget=target},
 redraw(node){if(!ctx||destroyed)return;if(node!==undefined&&(!owners.has(node)||owners.get(node).root!==root||!node.type))throw new TypeError('Expected graphical node owned by this document');if(pending!==null){cancelAnimationFrame(pending);pending=null}pendingTarget=undefined;pendingFull=false;renderEpoch++;renderTarget=node;ctx.save();try{ctx.resetTransform();ctx.clearRect(0,0,canvas.width,canvas.height);if(node===undefined){for(const child of owners.get(root).list)renderNode(ctx,child,runtime,properties,true);return}const ancestors=[];for(let parent=owners.get(node).parent;parent&&parent!==root;parent=owners.get(parent).parent)ancestors.push(parent);for(let i=ancestors.length-1;i>=0;i--){const ancestor=ancestors[i];if(ancestor.hidden)return;applyNodeState(ctx,ancestor,runtime,properties)}renderNode(ctx,node,runtime,properties,owners.get(node).parent===root)}finally{ctx.restore();renderTarget=undefined}},
 bounds(n){const pts=[];function visit(p,m){const b=p.localBounds?.(ctx,runtime),pad=p.stroke!=null||p.strokeStyle!=null||p.defaultStroke?num(p.strokeWidth,1)/2:0;if(b)for(const [x,y] of [[b[0]-pad,b[1]-pad],[b[2]+pad,b[1]-pad],[b[2]+pad,b[3]+pad],[b[0]-pad,b[3]+pad]])pts.push([m[0]*x+m[2]*y+m[4],m[1]*x+m[3]*y+m[5]]);for(const c of owners.get(p).list)visit(c,mul(m,matrix(c)))}visit(n,world(n));if(!pts.length){const m=world(n);pts.push([m[4],m[5]])}const r=surfaceRect(),sx=r?r.width/canvas.width:1,sy=r?r.height/canvas.height:1;const xs=pts.map(p=>p[0]*sx+(r?.left||0)),ys=pts.map(p=>p[1]*sy+(r?.top||0));const left=Math.min(...xs),top=Math.min(...ys),right=Math.max(...xs),bottom=Math.max(...ys);return {x:left,y:top,left,top,right,bottom,width:right-left,height:bottom-top}},
 toJSON(){return {children:owners.get(this).list.map(n=>n.toJSON())}},
 getValue(){return this.toJSON()},
 load(value){const input=copy(value);const list=input.children??input.objects;if(!Array.isArray(list))throw new TypeError('Expected children array');const next=list.map(n=>this.createElement(n.type,n));const seen=new Set();for(const n of next)for(const item of subtree(n)){if(seen.has(item._id))throw new Error('Duplicate internal ID');seen.add(item._id)}for(const n of [...owners.get(this).list])n.remove();for(const n of next)this.appendChild(n);return this}

});Object.defineProperties(root,{children:{get:()=>Object.freeze([...owners.get(root).list])},ready:{get:waitForResources}});if(canvas){const handlers=[];for(const type of ['pointerdown','pointermove','pointerup','pointercancel','click','dblclick']){const fn=e=>{const target=root.elementFromPoint(e.clientX,e.clientY)||root;const event=new CanvasEvent(type,{bubbles:true,cancelable:e.cancelable,clientX:e.clientX,clientY:e.clientY,pointerId:e.pointerId,button:e.button,buttons:e.buttons});if(!target.dispatchEvent(event))e.preventDefault()};canvas.addEventListener(type,fn);handlers.push([type,fn])}root.destroy=()=>{destroyed=true;if(pending!==null){cancelAnimationFrame(pending);pending=null}pendingTarget=undefined;pendingFull=false;renderTarget=undefined;renderEpoch++;for(const resource of images.values()){resource.settle('destroyed');resource.image.onload=null;resource.image.onerror=null;if(resource.kind==='video'){resource.image.removeAttribute('src');resource.image.load()}if(resource.objectURL&&!resource.objectURL.revoked){resource.objectURL.revoked=true;if(resource.kind!=='video')resource.image.removeAttribute('src');try{resource.objectURL.api.revokeObjectURL(resource.objectURL.url)}catch{}}}images.clear();for(const [type,fn] of handlers)canvas.removeEventListener(type,fn)}}return root}
