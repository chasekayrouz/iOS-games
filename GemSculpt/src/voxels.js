// Voxel model analysis: surface extraction, outward normals, and a visibility
// ("exposure") score per surface voxel so the puzzle only scrambles gems a
// player can actually see and tap from the allowed camera angles.

const DIRS6 = [
  [1, 0, 0], [-1, 0, 0],
  [0, 1, 0], [0, -1, 0],
  [0, 0, 1], [0, 0, -1],
];

// Roughly uniform directions on the sphere (Fibonacci lattice). We keep only
// directions a player could look from, given the pitch limits in the viewer.
function viewDirections(count, minY) {
  const dirs = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const y = 1 - (i / (count - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    const a = golden * i;
    if (y >= minY) dirs.push([Math.cos(a) * r, y, Math.sin(a) * r]);
  }
  return dirs;
}

export function analyzeModel(model) {
  const [X, Y, Z] = model.size;
  const grid = new Int16Array(X * Y * Z).fill(-1);
  const idx = (x, y, z) => (z * Y + y) * X + x;
  const inBounds = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < X && y < Y && z < Z;
  const occ = (x, y, z) => inBounds(x, y, z) && grid[idx(x, y, z)] >= 0;

  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (const [x, y, z, c] of model.voxels) {
    if (!inBounds(x, y, z)) continue;
    grid[idx(x, y, z)] = c;
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
    if (z < minZ) minZ = z; if (z > maxZ) maxZ = z;
  }
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2, cz = (minZ + maxZ) / 2;

  const surface = [];
  const isSurface = new Uint8Array(X * Y * Z);
  for (let z = minZ; z <= maxZ; z++) {
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const c = grid[idx(x, y, z)];
        if (c < 0) continue;
        let nx = 0, ny = 0, nz = 0, open = 0;
        for (const [dx, dy, dz] of DIRS6) {
          if (!occ(x + dx, y + dy, z + dz)) { nx += dx; ny += dy; nz += dz; open++; }
        }
        if (!open) continue;
        let len = Math.hypot(nx, ny, nz);
        if (len < 1e-6) {
          // Thin feature open on opposite sides: fall back to pointing away from center.
          nx = x - cx; ny = y - cy; nz = z - cz; len = Math.hypot(nx, ny, nz) || 1;
        }
        isSurface[idx(x, y, z)] = 1;
        surface.push({
          x, y, z, c,
          pos: [x - cx, y - cy, z - cz],
          normal: [nx / len, ny / len, nz / len],
          exposure: 0,
        });
      }
    }
  }

  // First interior layer: solid voxels touching the surface shell. Rendered as
  // dark filler so the gaps between gems never show the background through.
  const inner = [];
  for (let z = minZ; z <= maxZ; z++) {
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const i = idx(x, y, z);
        if (grid[i] < 0 || isSurface[i]) continue;
        let touches = false;
        for (let dz = -1; dz <= 1 && !touches; dz++)
          for (let dy = -1; dy <= 1 && !touches; dy++)
            for (let dx = -1; dx <= 1 && !touches; dx++) {
              const xx = x + dx, yy = y + dy, zz = z + dz;
              if (inBounds(xx, yy, zz) && isSurface[idx(xx, yy, zz)]) touches = true;
            }
        if (touches) inner.push({ pos: [x - cx, y - cy, z - cz], c: grid[i] });
      }
    }
  }

  // Exposure: fraction of plausible view directions from which the voxel's
  // center can see out of the model's bounding box without hitting a voxel.
  const dirs = viewDirections(48, -0.45);
  const step = 0.45;
  for (const s of surface) {
    let free = 0, total = 0, bestFacing = 0.3;
    s.clearView = null;
    for (const d of dirs) {
      // Only directions on the outward-facing hemisphere count.
      const facing = d[0] * s.normal[0] + d[1] * s.normal[1] + d[2] * s.normal[2];
      if (facing < 0.05) continue;
      total++;
      let px = s.x + d[0] * 0.7, py = s.y + d[1] * 0.7, pz = s.z + d[2] * 0.7;
      let blocked = false;
      for (let k = 0; k < 140; k++) {
        const rx = Math.round(px), ry = Math.round(py), rz = Math.round(pz);
        if (rx < minX - 1 || ry < minY - 1 || rz < minZ - 1 || rx > maxX + 1 || ry > maxY + 1 || rz > maxZ + 1) break;
        if (!(rx === s.x && ry === s.y && rz === s.z) && occ(rx, ry, rz)) { blocked = true; break; }
        px += d[0] * step; py += d[1] * step; pz += d[2] * step;
      }
      if (!blocked) {
        free++;
        // Keep a clear, reasonably front-on direction within the orbit
        // controls' pitch range, even for regions shaded by nearby geometry.
        if (d[1] >= -0.20 && d[1] <= 0.85 && facing > bestFacing) {
          s.clearView = d;
          bestFacing = facing;
        }
      }
    }
    s.exposure = total ? free / total : 0;
  }

  let radius = 0, radiusXZ = 0;
  for (const s of surface) {
    const [x, y, z] = s.pos;
    radius = Math.max(radius, Math.hypot(x, y, z));
    radiusXZ = Math.max(radiusXZ, Math.hypot(x, z));
  }

  return {
    surface,
    inner,
    occupied: occ,
    radius: radius + 0.8,
    radiusXZ: radiusXZ + 0.8,
    min: [minX - cx, minY - cy, minZ - cz],
    max: [maxX - cx, maxY - cy, maxZ - cz],
  };
}
