import { Chess } from 'chess.js';

const VALUES = { p:100, n:320, b:335, r:500, q:900, k:20000 };
const tables = {
  p: (r,c) => (r * 7) + (3.5 - Math.abs(3.5-c))*2,
  n: (r,c) => 18 - (Math.abs(3.5-r)+Math.abs(3.5-c))*5,
  b: (r,c) => 10 - (Math.abs(3.5-r)+Math.abs(3.5-c))*2,
  r: (r,c) => r*2,
  q: (r,c) => 5 - (Math.abs(3.5-r)+Math.abs(3.5-c)),
  k: (r,c) => -((Math.abs(3.5-r)+Math.abs(3.5-c))*2)
};
function evaluate(chess, perspective) {
  if (chess.isCheckmate()) return chess.turn() === perspective ? -100000 : 100000;
  if (chess.isDraw()) return 0;
  let score = 0;
  for (const row of chess.board()) for (const p of row) if (p) {
    const sign = p.color === perspective ? 1 : -1;
    score += sign * (VALUES[p.type] + tables[p.type](p.color === 'w' ? 7-(p.square[1]-1) : p.square[1]-1, p.square.charCodeAt(0)-97));
  }
  score += (chess.moves().length || 0) * (chess.turn() === perspective ? 1.5 : -1.5);
  return score;
}
function orderedMoves(chess) {
  return chess.moves({ verbose:true }).sort((a,b) => {
    const av = (a.captured ? VALUES[a.captured]*10-VALUES[a.piece] : 0) + (a.promotion ? VALUES[a.promotion] : 0);
    const bv = (b.captured ? VALUES[b.captured]*10-VALUES[b.piece] : 0) + (b.promotion ? VALUES[b.promotion] : 0);
    return bv-av;
  });
}
function search(chess, depth, alpha, beta, maximizing, perspective) {
  if (depth <= 0 || chess.isGameOver()) return evaluate(chess,perspective);
  const moves = orderedMoves(chess);
  if (!moves.length) return evaluate(chess,perspective);
  if (maximizing) {
    let best = -Infinity;
    for (const m of moves) {
      chess.move(m);
      const value = search(chess,depth-1,alpha,beta,false,perspective);
      chess.undo();
      best = Math.max(best,value); alpha = Math.max(alpha,best);
      if (beta <= alpha) break;
    }
    return best;
  }
  let best = Infinity;
  for (const m of moves) {
    chess.move(m);
    const value = search(chess,depth-1,alpha,beta,true,perspective);
    chess.undo();
    best = Math.min(best,value); beta = Math.min(beta,best);
    if (beta <= alpha) break;
  }
  return best;
}
export function chooseChessMove(fen, level='Средний') {
  const chess = new Chess(fen);
  if (chess.isGameOver()) return null;
  const depth = level === 'Сложный' ? 3 : level === 'Лёгкий' ? 1 : 2;
  const perspective = chess.turn();
  const moves = orderedMoves(chess);
  let best = null, bestScore = -Infinity;
  for (const m of moves) {
    chess.move(m);
    const score = search(chess,depth-1,-Infinity,Infinity,false,perspective);
    chess.undo();
    if (score > bestScore) { bestScore=score; best=m; }
  }
  return best ? { from:best.from, to:best.to, promotion:best.promotion } : null;
}
