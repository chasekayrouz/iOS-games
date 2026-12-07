import {build,palette} from '../../src/model/dog.js';
import {mkdirSync,writeFileSync} from 'node:fs';
import {deflateSync,crc32} from 'node:zlib';
const start=performance.now();
const {size,voxels}=build();
const ms=performance.now()-start;
const key=(x,y,z)=>((x+1)*64+y+1)*64+z+1;
const occupied=new Set(voxels.map(([x,y,z])=>key(x,y,z)));
const dirs=[1,-1,64,-64,4096,-4096];
const counts=palette.map(()=>0);
for(const [x,y,z,c] of voxels)
  if(dirs.some(d=>!occupied.has(key(x,y,z)+d))) counts[c]++;
const remaining=new Set(occupied);
let components=0;
while(remaining.size){
  components++;
  const stack=[remaining.values().next().value];
  remaining.delete(stack[0]);
  while(stack.length){
    const k=stack.pop();
    for(const d of dirs) if(remaining.delete(k+d)) stack.push(k+d);
  }
}
console.log({size,ms,total:voxels.length,surface:counts.reduce((a,b)=>a+b),counts,components});
const out=new URL('./out/',import.meta.url);
mkdirSync(out,{recursive:true});
function chunk(tag,data){
  const bytes=Buffer.concat([Buffer.from(tag),data]);
  const head=Buffer.alloc(4),tail=Buffer.alloc(4);
  head.writeUInt32BE(data.length); tail.writeUInt32BE(crc32(bytes));
  return Buffer.concat([head,bytes,tail]);
}
// Orthographic rays traverse the cube lattice to their first occupied cell.
function render(name,yaw,pitch){
  const angle=Math.PI/180, a=yaw*angle,b=pitch*angle;
  const view=[Math.sin(a)*Math.cos(b),Math.sin(b),Math.cos(a)*Math.cos(b)];
  const right=[Math.cos(a),0,-Math.sin(a)];
  const up=[-Math.sin(a)*Math.sin(b),Math.cos(b),-Math.cos(a)*Math.sin(b)];
  const w=440,h=340,stride=w*3+1, pixels=Buffer.alloc(stride*h);
  const colors=palette.map(p=>p.hex.slice(1).match(/../g).map(s=>parseInt(s,16)));
  const grid=new Map(voxels.map(([x,y,z,c])=>[key(x,y,z),c]));
  for(let j=0;j<h;j++) for(let i=0;i<w;i++){
    const origin=view.map((v,k)=>size[k]/2+v*60+right[k]*(i+.5-w/2)/8+up[k]*(h/2-j-.5)/8);
    const cell=origin.map(Math.floor);
    const step=view.map(v=>-Math.sign(v));
    const delta=view.map(v=>Math.abs(v)>1e-8?1/Math.abs(v):Infinity);
    const next=cell.map((v,k)=>Number.isFinite(delta[k])?Math.abs(v+(step[k]>0?1:0)-origin[k])*delta[k]:Infinity);
    let rgb=[244,239,230];
    for(;;){
      const d=next.indexOf(Math.min(...next)), t=next[d];
      if(t>100) break;
      cell[d]+=step[d]; next[d]+=delta[d];
      if(cell.some((v,k)=>v<0||v>=size[k])) continue;
      const c=grid.get(key(...cell));
      if(c===undefined) continue;
      const light=[.83,1.06,.96][d];
      rgb=colors[c].map(v=>Math.min(255,Math.round(v*light)));
      break;
    }
    pixels.set(rgb,j*stride+i*3+1);
  }
  const header=Buffer.alloc(13);
  header.writeUInt32BE(w);header.writeUInt32BE(h,4);header[8]=8;header[9]=2;
  writeFileSync(new URL(name+'.png',out),Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),chunk('IDAT',deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))]));
}
for(const view of [['front',0,0],['default',0,15],['side',90,0],['top',0,90],['three-quarter',32,23]]) render(...view);
