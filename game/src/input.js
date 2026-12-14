// Keyboard turns: arrows/WASD for the cardinal points, QEZC for diagonals,
// and single keys for the tactical verbs (brace, throw, potion, wait).
const MOVES = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
  q: [-1, -1], e: [1, -1], z: [-1, 1], c: [1, 1],
  k: [0, -1], j: [0, 1], h: [-1, 0], l: [1, 0],
  y: [-1, -1], u: [1, -1], b: null, // b is brace, handled below
};

export function actionForKey(key) {
  if (key === 'b' || key === 'B') return { type: 'brace' };
  if (key === 'f' || key === 'F') return { type: 'throw' };
  if (key === '1') return { type: 'potion' };
  if (key === '.' || key === ' ') return { type: 'wait' };
  const move = MOVES[key] || MOVES[key.toLowerCase()];
  if (move) return { type: 'move', dx: move[0], dy: move[1] };
  return null;
}
