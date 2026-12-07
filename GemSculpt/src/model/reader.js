// A reader propped on her elbows on a low rug. +z is the open book.
// Broad, unbroken areas of fabric and paper double as playable color regions.
export const palette = [
  ['Onyx', '#100e0f'], ['Honey', '#d49a75'],
  ['Peach', '#f3bb93'], ['Blush', '#de8783'], ['Pearl', '#ffefce'],
  ['Butter', '#edc55f'], ['Denim', '#42708d'], ['Lagoon', '#287d78'],
  ['Rose', '#c9788c'], ['Petal', '#edb6b3'], ['Berry', '#a6445f'],
  ['Gold', '#efae51'], ['Sepia', '#ac8067'], ['Chestnut', '#65413e'],
].map(([name, hex]) => ({ name, hex }));
const [ONYX, TAN, SKIN, CHEEK, PAPER, KNIT, JEANS, COVER, RUG, EDGE, RIBBON, GOLD, INK, IRIS] =
  palette.map((_, i) => i);

export const patchColors = [ONYX, SKIN, PAPER, KNIT, JEANS, COVER, RUG, EDGE, RIBBON, INK];

export function build() {
  const size = [45, 30, 48];
  const cells = new Map();
  const put = (x, y, z, c) => {
    const ix = x + 22, iz = z + 22;
    if (ix < 0 || ix >= size[0] || y < 0 || y >= size[1] || iz < 0 || iz >= size[2]) return;
    cells.set((iz * size[1] + y) * size[0] + ix, [ix, y, iz, c]);
  };
  // Sweep a soft form along a short path, interpolating between ellipsoids.
  function blob(x, y, z, rx, ry, rz, color) {
    for (let k = Math.ceil(z-rz); k <= z+rz; k++)
      for (let j = Math.max(0, Math.ceil(y-ry)); j <= y+ry; j++)
        for (let i = Math.ceil(x-rx); i <= x+rx; i++) {
          const d = ((i-x)/rx)**2 + ((j-y)/ry)**2 + ((k-z)/rz)**2;
          if (d <= 1) put(i, j, k, color);
        }
  }
  function sweep(points, color) {
    for (let n = 1; n < points.length; n++) {
      const a = points[n-1], b = points[n];
      const steps = Math.ceil(Math.hypot(b[0]-a[0], b[1]-a[1], b[2]-a[2]) * 1.6) || 1;
      for (let j = 0; j <= steps; j++) blob(...a.map((v, k) => v + (b[k]-v)*j/steps), color);
    }
  }

  // Oval braided rug, with a pair of woven border bands.
  for (let z = -20; z <= 21; z++) for (let x = -20; x <= 20; x++) {
    const r = ((x+0.5)/20)**2 + ((z-0.5)/20.5)**2;
    if (r > 1) continue;
    put(x, 0, z, RIBBON);
    put(x, 1, z, r > 0.89 || (r > 0.69 && r < 0.76) ? EDGE : RUG);
  }

  // Bent knees, short ivory socks and a soft pullover. The body runs
  // diagonally away from the book so both feet read from the opening angle.
  for (const [hipX, footX, footZ, height] of [[-3,-12,-14,10],[2,-5,-17,13]]) {
    sweep([[hipX,5,-5,4.1,3.1,4], [footX,4,-12,3,2.6,3],
      [footX, height-2,footZ,2.4,3,2.5]], JEANS);
    sweep([[footX,height-1,footZ,2.2,2.5,2.5],
      [footX-0.8,height+1,footZ-1.5,2.1,2.2,2.7]], PAPER);
  }
  sweep([[-2,5.8,-6,6.6,4,4],[0,7,-2,7,5.2,5],[3,8.2,2.5,7.8,5,4.7]], KNIT);
  for (const [shoulder, elbow, wrist] of [
    [[-2,9,3],[-6.1,4.4,6.7],[-3.6,4.6,11.4]],
    [[8,9,2.6],[12.2,4.3,5.5],[13.8,4.7,10.5]],
  ]) {
    sweep([[...shoulder,3.3,3.3,3.3],[...elbow,3,2.5,3],[...wrist,2.2,2,2.3]], KNIT);
    blob(...wrist,2.3,1.8,2.5,PAPER);
  }

  // Long hair draped over her back, divided into tapered overlapping locks.
  sweep([[3,18,0,8.6,5.2,6],[2,13,-1.4,9,6,5.6],[0,9,-4.8,8.2,4.8,6],
    [-2,8,-8.4,6.4,2.8,5],[-4,7.5,-11,3.4,1.4,3.5]], ONYX);
  for (const [a,b,c] of [[-4,-6,-8],[8,7,4]]) {
    sweep([[a,18,-1,2,3,3],[b,12,-5,2.3,3,3],[c,8.8,-10,1.2,1.6,3]], ONYX);
  }

  // Head tilted down toward the pages. Features follow its curved surface,
  // so eyes, smile and hairline read from both front and three-quarter views.
  // One light-catching facet inside each dark eye survives the phone scale.
  const eye = [' ### ', '#*###', '#o###', ' ooo '];
  const eyeColors = { '#': ONYX, '*': PAPER, o: IRIS };
  const tilt = 0.19, co = Math.cos(tilt), si = Math.sin(tilt);
  for (let z = -6; z <= 14; z++) for (let y = 3; y <= 25; y++) for (let x = -7; x <= 14; x++) {
    const u = x-3, dy = y-14, dz = z-4;
    const v = co*dy + si*dz, w = -si*dy + co*dz;
    const cheekWidth = 9.1 * (1 + 0.12 * Math.min(v/9, 0));
    const face = (u/cheekWidth)**2 + (v/9.1)**2 + (w/7.5)**2;
    const cap = (u/9.65)**2 + ((v-0.9)/9.4)**2 + ((w+0.55)/7.9)**2;
    const hairline = 6.5 - 0.45*Math.abs(u+0.6) - 0.032*u*u;
    if (cap <= 1 && (v > hairline || w < -0.7 || (Math.abs(u)>7.5 && w<3.7))) {
      put(x,y,z,ONYX);
    } else if (face <= 1) {
      let color = w < 0 ? TAN : SKIN;
      if (w > 2) {
        const d = Math.abs(u)-3.9;
        const eyeX = x - (u < 0 ? -3 : 5);
        const facet = eye[14-y]?.[eyeX];
        if (facet && eyeColors[facet] !== undefined) color = eyeColors[facet];
        if (Math.abs(u) === 6 && y === 14) color = ONYX;
        if (Math.abs(d)<2.1 && Math.abs(v-(3.55 + 0.38*(1-d*d/4) - 0.16*d)) < 0.51) color = ONYX;
        if (((Math.abs(u)-5.65)/1.65)**2 + ((v+2.8)/0.9)**2 <= 1) color = CHEEK;
        if ((Math.abs(u)<=1 && y===8) || (Math.abs(u)===2 && y===9)) color = RIBBON;
      }
      put(x,y,z,color);
    }
  }
  blob(3,11.3,11.2,0.97,1.0,1.15,TAN);
  for (const [x,z,tip] of [[-4.2,5.4,-6.7],[10.8,4.7,12]]) {
    sweep([[x,17,z,2.25,4.4,3.3],[x,11.5,z+0.4,2.2,3.7,3.3],
      [tip,7,z+1,1.9,2.9,2.9],[tip+0.5,5.3,z+2,1.15,1.4,2]],ONYX);
  }
  // A little gold hoop peeks through the hair on each side.
  for (const x of [-4,10]) {
    blob(x,12,8.6,1.35,2,1.1,SKIN);
    put(x,11,10,GOLD);
    put(x,10,10,GOLD);
  }

  // Open clothbound book. The page blocks rise from a low central gutter,
  // with curved fore-edges, a stitched spine and a ribbon trailing forward.
  for (let x = -11; x <= 11; x++) for (let depth = -5; depth <= 5; depth++) {
    const a = Math.abs(x);
    const z = 15+depth-Math.round(a*0.13);
    const px = x+4;
    put(px,2,z,COVER);
    if (a === 11 || Math.abs(depth) === 5) continue;
    const pageTop = Math.round(3.45 + 1.75*Math.sin(a*Math.PI/11) + (5-depth)*0.04);
    for (let y = 3; y <= pageTop; y++) put(px,y,z,PAPER);
    if (a === 0) put(px,pageTop,z,INK);
    // An illustrated heart faces the reader on the left-hand page.
    if (x < 0 && ((depth === -2 && (a === 4 || a === 7)) ||
        (depth === -1 && a >= 3 && a <= 8) || (depth === 0 && a >= 4 && a <= 7) ||
        (depth === 1 && a >= 5 && a <= 6))) put(px,pageTop,z,RIBBON);
    if (x > 0 && (depth === -2 || depth === 0 || depth === 2) &&
        a >= 3 && a <= (depth === 2 ? 6 : 8)) put(px,pageTop,z,INK);
    if (depth === 4 && pageTop >= 5) put(px,3,z,INK);
    if (x === 1 && depth >= 2) put(px,pageTop,z,RIBBON);
  }
  for (let z = 18; z <= 22; z++) put(5, z < 20 ? 3 : 2,z,RIBBON);
  blob(-3.7,5.1,12.3,2,1.3,2.3,SKIN);
  blob(13.5,5,11.8,1.9,1.3,2.2,SKIN);
  return { size, voxels: [...cells.values()] };
}
