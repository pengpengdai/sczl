// Row-major 5×5 board. Stars leave the board as soon as they reach row five.
export function pop(grid, i) {
  if (!grid[i] || grid[i] === "star") return null;
  const group = new Set([i]);
  for (const j of group) {
    for (const k of [j-5, j+5, j-1, j+1]) {
      if (Math.abs(k%5-j%5) <= 1 && grid[k] === grid[i]) group.add(k);
    }
  }
  const next = Array(25).fill(null);
  const drops = Array(25).fill(0);
  let saved = 0;
  for (let x=0; x<5; x++) {
    let dest = 20+x;
    for (let j=dest; j>=0; j-=5) {
      if (!grid[j] || group.has(j)) continue;
      if (grid[j] === "star" && dest >= 20) { saved++; continue; }
      next[dest] = grid[j];
      drops[dest] = (dest-j)/5;
      dest -= 5;
    }
  }
  return { grid: next, drops, saved, size: group.size };
}

// A solution only needs to tap groups touching one of the two star columns.
export function solvable(grid, moves) {
  if (!grid.includes("star")) return true;
  if (!moves) return false;
  const seen = new Set();
  for (const x of [1,3]) {
    if (grid[x] !== "star" && !grid.some((v,i) => i%5 === x && v === "star")) continue;
    for (let j=x+20; j>=x; j-=5) {
      const step = pop(grid,j);
      if (!step || seen.has(step.grid.join())) continue;
      seen.add(step.grid.join());
      if (solvable(step.grid,moves-1)) return true;
    }
  }
  return false;
}

export function makeRescue(rng) {
  for (let attempt=0; attempt<12; attempt++) {
    const grid = Array.from({length:25}, () => ["red","blue","yellow"][Math.floor(rng()*3)]);
    grid[1] = grid[3] = "star";
    if (!solvable(grid,2) && solvable(grid,4)) return grid;
  }
  return ["red","star","yellow","star","blue",
    "blue","red","blue","yellow","red",
    "red","red","blue","yellow","blue",
    "yellow","blue","blue","red","yellow",
    "blue","blue","yellow","red","red"];
}
