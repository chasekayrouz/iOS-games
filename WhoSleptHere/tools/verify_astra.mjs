// Run with node WhoSleptHere/tools/verify_astra.mjs
import { readFileSync } from 'node:fs';

function weightGrid(cells) {
  const xs = cells.map(([x]) => x);
  const ys = cells.map(([, y]) => y);
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  const width = Math.max(...xs) - left + 1;
  const height = Math.max(...ys) - top + 1;
  const grid = Array.from({ length: height }, () => Array(width).fill(0));
  for (const [x, y, weight] of cells) grid[y - top][x - left] = weight;
  return grid;
}

function turnClockwise(grid) {
  return grid[0].map((_, column) => grid.map(row => row[column]).reverse());
}

function placements(level, animal, cellUnits, intended) {
  // Codes identify physical weight distributions. Zero represents the tray.
  const choices = new Map([[0n, 0n]]);
  let intendedCode = intended ? undefined : 0n;
  for (const [pose, { cells }] of Object.entries(animal.poses)) {
    if (level.poses === false && pose !== animal.defaultPose) continue;
    let grid = weightGrid(cells);
    for (let rot = 0; rot < 4; rot++, grid = turnClockwise(grid)) {
      const width = grid[0].length;
      const height = grid.length;
      if (width > level.cols || height > level.rows) continue;
      let originCode = 0n;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          originCode += BigInt(grid[y][x]) * cellUnits[y * level.cols + x];
        }
      }
      for (let y = 0; y + height <= level.rows; y++) {
        for (let x = 0; x + width <= level.cols; x++) {
          const code = originCode * cellUnits[y * level.cols + x];
          if (intended?.pose === pose && intended.rot === rot && intended.x === x && intended.y === y) {
            intendedCode = code;
          }
          if (choices.has(code)) continue;
          let furMask = 0n;
          for (const [i, clue] of level.fur.entries()) {
            if (clue.fur === animal.fur && grid[clue.y - y]?.[clue.x - x] > 0) {
              furMask |= 1n << BigInt(i);
            }
          }
          choices.set(code, furMask);
        }
      }
    }
  }
  return { choices, intendedCode };
}

export function verifyLevel(level, animals) {
  // One integer digit per board cell. The radix exceeds any possible stack
  // and any observed digit, so adding codes can never carry between cells.
  const maxStack = level.tray.reduce((sum, id) => {
    const weights = Object.values(animals[id].poses).flatMap(pose => pose.cells.map(cell => cell[2]));
    return sum + Math.max(...weights);
  }, 0);
  const radix = BigInt(Math.max(9, maxStack) + 1);
  const cellUnits = Array.from({ length: level.rows * level.cols }, (_, i) => radix ** BigInt(i));
  const target = [...level.depth.join('')].reduce((sum, digit, i) => sum + BigInt(digit) * cellUnits[i], 0n);
  const allFur = (1n << BigInt(level.fur.length)) - 1n;
  const design = new Map(level.solution.map(piece => [piece.id, piece]));
  const designUsesTray = design.size === level.solution.length && [...design.keys()].every(id => level.tray.includes(id));
  const pieces = level.tray.map(id => placements(level, animals[id], cellUnits, design.get(id)));
  let solutions = 0;
  let ignoringFur = 0;
  let designerFound = false;

  function enumerate(slot, total, fur, matchesDesign) {
    if (slot === pieces.length) {
      if (total !== target) return;
      ignoringFur++;
      if (fur !== allFur) return;
      solutions++;
      if (matchesDesign) designerFound = true;
      return;
    }
    const { choices, intendedCode } = pieces[slot];
    for (const [code, furMask] of choices) {
      enumerate(slot + 1, total + code, fur | furMask, matchesDesign && code === intendedCode);
    }
  }
  enumerate(0, 0n, 0n, designUsesTray);
  return { solutions, designerFound, ignoringFur };
}

if (import.meta.main) {
  const { animals, levels } = JSON.parse(readFileSync(new URL('./levels.json', import.meta.url), 'utf8'));
  for (const [i, level] of levels.entries()) {
    const { solutions, designerFound, ignoringFur } = verifyLevel(level, animals);
    console.log(`L${i + 1} ${level.name} | solutions ${solutions} | designer ${designerFound ? 'valid' : 'INVALID'} | ignoring fur ${ignoringFur}`);
    if (solutions === 0 || !designerFound) process.exitCode = 1;
  }
}
