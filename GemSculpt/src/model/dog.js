export const palette = [
  ['Golden fur','#E8AE62'], ['Vanilla cream','#FFE5B8'], ['Deep amber','#B87336'],
  ['Espresso','#302121'], ['Rosewood nose','#955451'], ['Pink tongue','#FA91AB'],
  ['Dusty blue','#668BB5'], ['Cherry toy','#DE4335']
].map(([name, hex]) => ({name, hex}));

export function build() {
  const size = [44,32,25], cells = new Int8Array(44*30*30).fill(-1);
  const index = (x,y,z) => (x*30+y)*30+z;
  function ell(cx,cy,cz,rx,ry,rz,color) {
    for(let x=Math.max(0,Math.ceil(cx-rx)); x<=Math.min(43,cx+rx); x++)
      for(let y=Math.max(0,Math.ceil(cy-ry)); y<=Math.min(29,cy+ry); y++)
        for(let z=Math.max(0,Math.ceil(cz-rz)); z<=Math.min(29,cz+rz); z++)
          if(((x-cx)/rx)**2+((y-cy)/ry)**2+((z-cz)/rz)**2<=1)
            cells[index(x,y,z)] = color;
  }
  const bed = new Int8Array(cells.length).fill(-1);
  for(let x=0;x<44;x++) for(let z=0;z<26;z++) for(let y=0;y<7;y++){
    const dx=Math.max(0,Math.abs(x-21.5)-16), dz=Math.max(0,Math.abs(z-12.5)-5);
    if(dx*dx+dz*dz <= (y===0||y===6?7:7.5)**2) bed[index(x,y,z)]=6;
  }
  ell(17,9,11,15,8,8,0); // Reclining flank and tucked haunch
  ell(10,7,15,7,5,5,0);
  ell(8,5,8,7,3,4,2);
  ell(27,12,13,9,10,8,0);
  ell(29,11,17,6,7,5,1);
  for(let i=0;i<11;i++){
    ell(32+i*.8,6-i*.12,13+i*.48,3,2.5,3,i>7?1:0);
    ell(24+i*.39,6-i*.16,17+i*.94,3.3,2.8,3,i>6?1:0);
  }
  ell(28,3,27,2.8,3,2.2,1);
  ell(29,20,15,8.6,7.5,6.8,0);
  for(const sign of [-1,1]){
    for(let i=0;i<6;i++){
      ell(29+sign*(5+i*.42),23+i*.93,13+i*.22,3.4-i*.42,2,3-i*.30,0);
      ell(29+sign*(6+i*.35),27-i*.5,15+i*.45,2.3-i*.29,1.5,1.6,2);
    }
    ell(29+sign*6.3,18.5,15,3.4,4.1,4.5,0);
    
  }
  // Tiny reflected highlights share the cream fur swatch.
  for(const left of [24,32]) for(let dx=0;dx<3;dx++) for(let dy=0;dy<3;dy++){
    if(dy===0 && dx===2) continue;
    for(let z=19;z<=22;z++) cells[index(left+dx,22+dy,z)]=(dx===0 && dy===2 && z===22)?1:3;
  }
  ell(29,16.4,20,4.7,3.1,4,1);
  ell(29,17.4,21.2,4.7,2.9,3.6,3);
  ell(29.5,16.2,24,2.3,1.7,1.6,5);
  for(const sign of [-1,1]) ell(29+sign*1.85,19.3,21.8,2.9,1.9,3.4,1);
  ell(29,20.6,24,2.3,1.5,1.8,4);
  ell(20,5,21,2.8,2.8,2.8,7);
  const letters = [
    ['.##.','#..#','#..#','#..#','.##.'],
    ['#..','#..','#..','#..','###'],
    ['#..','#..','#..','#..','###'],
    ['#...#','.#.#.','..#..','..#..','..#..']
  ];
  let start=6;
  for(const glyph of letters){
    glyph.forEach((row,i)=>Array.from(row).forEach((v,j)=>{
      if(v==='#') bed[index(start+j,5-i,25)]=3;
    }));
    start+=glyph[0].length+1;
  }
  const voxels=[];
  for(let x=0;x<44;x++) for(let y=0;y<size[1];y++) for(let z=0;z<size[2];z++){
    const depth=Math.round(z*29/24);
    const dog=y>=2?cells[index(x,y-2,depth)]:-1;
    const c=dog>=0?dog:(y<7?bed[index(x,y,depth)]:-1);
    if(c>=0) voxels.push([x,y,z,c]);
  }
  // Claude review tweak: shape the nose as a rounded inverted trapezoid. Drop the
  // stray top nub (reads as a mustache in gems) and trim the bottom-row corners.
  const nose = voxels.filter(v=>v[3]===4);
  const top = Math.max(...nose.map(v=>v[1])), bottom = Math.min(...nose.map(v=>v[1]));
  const xs = nose.filter(v=>v[1]===bottom).map(v=>v[0]);
  const [lo, hi] = [Math.min(...xs), Math.max(...xs)];
  for(const v of nose){
    if(v[1]===top && nose.filter(n=>n[1]===top).length<=4) v[3]=0;
    else if(v[1]===bottom && (v[0]===lo || v[0]===hi)) v[3]=1;
  }
  return {size,voxels};
}
export default {id:'dog',title:'Olly',palette,build};
