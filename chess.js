/* Chess scene on the homepage: the rules of chess, a small engine and "bot-me",
   a roughly 1200-rated version of David that plays his openings. */
(() => {
  "use strict";

  const WHITE = "w";
  const BLACK = "b";
  const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

  // The board uses the 0x88 layout: a8 = 0, h8 = 7, a1 = 112, h1 = 119.
  // Any square where (square & 0x88) is not 0 is off the board.
  const KNIGHT_STEPS = [-33, -31, -18, -14, 14, 18, 31, 33];
  const KING_STEPS = [-17, -16, -15, -1, 1, 15, 16, 17];
  const DIAGONALS = [-17, -15, 15, 17];
  const STRAIGHTS = [-16, -1, 1, 16];
  const SLIDES = { b: DIAGONALS, r: STRAIGHTS, q: [...DIAGONALS, ...STRAIGHTS] };
  const CASTLE_BITS = { K: 1, Q: 2, k: 4, q: 8 };
  const CASTLE_MASK = new Array(128).fill(15);
  CASTLE_MASK[116] = 12; // e1: White loses both castling rights
  CASTLE_MASK[4] = 3;    // e8: Black loses both castling rights
  CASTLE_MASK[119] = 14; // h1
  CASTLE_MASK[112] = 13; // a1
  CASTLE_MASK[7] = 11;   // h8
  CASTLE_MASK[0] = 7;    // a8

  const other = (color) => (color === WHITE ? BLACK : WHITE);
  const colorOf = (piece) => (piece === piece.toUpperCase() ? WHITE : BLACK);
  const typeOf = (piece) => piece.toLowerCase();
  const squareName = (sq) => "abcdefgh"[sq & 7] + (8 - (sq >> 4));
  const squareIndex = (name) => (8 - Number(name[1])) * 16 + (name.charCodeAt(0) - 97);
  const uciOf = (move) => squareName(move.from) + squareName(move.to) + (move.promotion || "");

  class Game {
    constructor(fen = START_FEN) {
      this.load(fen);
    }

    load(fen) {
      const [placement, turn, castling, ep, half, full] = fen.trim().split(/\s+/);
      this.board = new Array(128).fill(null);
      this.kings = { w: -1, b: -1 };
      let sq = 0;
      for (const ch of placement) {
        if (ch === "/") { sq += 8; continue; }
        if (/\d/.test(ch)) { sq += Number(ch); continue; }
        this.board[sq] = ch;
        if (ch === "K") this.kings.w = sq;
        if (ch === "k") this.kings.b = sq;
        sq += 1;
      }
      this.turn = turn === BLACK ? BLACK : WHITE;
      this.castling = 0;
      if (castling && castling !== "-") for (const ch of castling) this.castling |= CASTLE_BITS[ch] || 0;
      this.ep = ep && ep !== "-" ? squareIndex(ep) : -1;
      this.half = Number(half) || 0;
      this.full = Number(full) || 1;
      this.history = [];
      this.positions = [this.key()];
    }

    isAttacked(sq, by) {
      const board = this.board;
      const pawn = by === WHITE ? "P" : "p";
      for (const step of by === WHITE ? [15, 17] : [-15, -17]) {
        const from = sq + step;
        if (!(from & 0x88) && board[from] === pawn) return true;
      }
      const knight = by === WHITE ? "N" : "n";
      for (const step of KNIGHT_STEPS) {
        const from = sq + step;
        if (!(from & 0x88) && board[from] === knight) return true;
      }
      const king = by === WHITE ? "K" : "k";
      for (const step of KING_STEPS) {
        const from = sq + step;
        if (!(from & 0x88) && board[from] === king) return true;
      }
      const queen = by === WHITE ? "Q" : "q";
      const bishop = by === WHITE ? "B" : "b";
      const rook = by === WHITE ? "R" : "r";
      for (const step of DIAGONALS) {
        for (let from = sq + step; !(from & 0x88); from += step) {
          const piece = board[from];
          if (!piece) continue;
          if (piece === bishop || piece === queen) return true;
          break;
        }
      }
      for (const step of STRAIGHTS) {
        for (let from = sq + step; !(from & 0x88); from += step) {
          const piece = board[from];
          if (!piece) continue;
          if (piece === rook || piece === queen) return true;
          break;
        }
      }
      return false;
    }

    inCheck(color = this.turn) {
      return this.isAttacked(this.kings[color], other(color));
    }

    // Every legal move for the side to move. capturesOnly also keeps promotions.
    moves(capturesOnly = false) {
      const board = this.board;
      const us = this.turn;
      const them = other(us);
      const list = [];
      const add = (from, to, flag, captured = null, promotion = null) => {
        list.push({ from, to, flag, piece: board[from], captured, promotion });
      };

      for (let from = 0; from < 128; from += 1) {
        if (from & 0x88) { from += 7; continue; }
        const piece = board[from];
        if (!piece || colorOf(piece) !== us) continue;
        const type = typeOf(piece);

        if (type === "p") {
          const step = us === WHITE ? -16 : 16;
          const lastRow = us === WHITE ? 0 : 7;
          const addPawn = (to, flag, captured) => {
            if ((to >> 4) === lastRow) for (const promo of ["q", "r", "b", "n"]) add(from, to, flag, captured, promo);
            else add(from, to, flag, captured);
          };
          const one = from + step;
          if (!(one & 0x88) && !board[one]) {
            if (!capturesOnly || (one >> 4) === lastRow) addPawn(one, "n", null);
            const two = one + step;
            if (!capturesOnly && (from >> 4) === (us === WHITE ? 6 : 1) && !board[two]) add(from, two, "b");
          }
          for (const side of us === WHITE ? [-17, -15] : [15, 17]) {
            const to = from + side;
            if (to & 0x88) continue;
            const target = board[to];
            if (target && colorOf(target) === them) addPawn(to, "c", target);
            else if (to === this.ep) add(from, to, "e", us === WHITE ? "p" : "P");
          }
        } else if (type === "n" || type === "k") {
          for (const step of type === "n" ? KNIGHT_STEPS : KING_STEPS) {
            const to = from + step;
            if (to & 0x88) continue;
            const target = board[to];
            if (!target) { if (!capturesOnly) add(from, to, "n"); }
            else if (colorOf(target) === them) add(from, to, "c", target);
          }
        } else {
          for (const step of SLIDES[type]) {
            for (let to = from + step; !(to & 0x88); to += step) {
              const target = board[to];
              if (!target) { if (!capturesOnly) add(from, to, "n"); continue; }
              if (colorOf(target) === them) add(from, to, "c", target);
              break;
            }
          }
        }
      }

      if (!capturesOnly) {
        const home = us === WHITE ? 116 : 4;
        const [kingSide, queenSide] = us === WHITE ? [1, 2] : [4, 8];
        if (this.kings[us] === home && !this.isAttacked(home, them)) {
          if ((this.castling & kingSide) && !board[home + 1] && !board[home + 2] &&
              !this.isAttacked(home + 1, them) && !this.isAttacked(home + 2, them)) add(home, home + 2, "k");
          if ((this.castling & queenSide) && !board[home - 1] && !board[home - 2] && !board[home - 3] &&
              !this.isAttacked(home - 1, them) && !this.isAttacked(home - 2, them)) add(home, home - 2, "q");
        }
      }

      return list.filter((move) => {
        this.make(move);
        const safe = !this.isAttacked(this.kings[us], them);
        this.undo();
        return safe;
      });
    }

    make(move) {
      const board = this.board;
      const us = this.turn;
      this.history.push({ move, castling: this.castling, ep: this.ep, half: this.half });
      board[move.to] = move.promotion ? (us === WHITE ? move.promotion.toUpperCase() : move.promotion) : move.piece;
      board[move.from] = null;
      if (move.flag === "e") board[move.to + (us === WHITE ? 16 : -16)] = null;
      else if (move.flag === "k") { board[move.to - 1] = board[move.to + 1]; board[move.to + 1] = null; }
      else if (move.flag === "q") { board[move.to + 1] = board[move.to - 2]; board[move.to - 2] = null; }
      if (typeOf(move.piece) === "k") this.kings[us] = move.to;
      this.castling &= CASTLE_MASK[move.from] & CASTLE_MASK[move.to];
      this.ep = move.flag === "b" ? (move.from + move.to) / 2 : -1;
      this.half = typeOf(move.piece) === "p" || move.captured ? 0 : this.half + 1;
      if (us === BLACK) this.full += 1;
      this.turn = other(us);
    }

    undo() {
      const last = this.history.pop();
      if (!last) return null;
      const { move } = last;
      const board = this.board;
      const us = other(this.turn);
      this.turn = us;
      board[move.from] = move.piece;
      board[move.to] = move.flag === "e" ? null : move.captured;
      if (move.flag === "e") board[move.to + (us === WHITE ? 16 : -16)] = move.captured;
      else if (move.flag === "k") { board[move.to + 1] = board[move.to - 1]; board[move.to - 1] = null; }
      else if (move.flag === "q") { board[move.to - 2] = board[move.to + 1]; board[move.to + 1] = null; }
      if (typeOf(move.piece) === "k") this.kings[us] = move.from;
      this.castling = last.castling;
      this.ep = last.ep;
      this.half = last.half;
      if (us === BLACK) this.full -= 1;
      return move;
    }

    // A real move in the game (counted for threefold repetition).
    play(move) {
      this.make(move);
      this.positions.push(this.key());
    }

    takeBack() {
      const move = this.undo();
      if (move) this.positions.pop();
      return move;
    }

    key() {
      let text = "";
      for (let sq = 0; sq < 128; sq += 1) {
        if (sq & 0x88) { sq += 7; continue; }
        text += this.board[sq] || ".";
      }
      // The en passant square only matters when a pawn could actually take.
      let ep = "-";
      if (this.ep !== -1) {
        const pawn = this.turn === WHITE ? "P" : "p";
        const sources = this.turn === WHITE ? [this.ep + 15, this.ep + 17] : [this.ep - 15, this.ep - 17];
        if (sources.some((sq) => !(sq & 0x88) && this.board[sq] === pawn)) ep = String(this.ep);
      }
      return `${text} ${this.turn} ${this.castling} ${ep}`;
    }

    insufficientMaterial() {
      const minors = [];
      for (let sq = 0; sq < 128; sq += 1) {
        if (sq & 0x88) { sq += 7; continue; }
        const piece = this.board[sq];
        if (!piece || typeOf(piece) === "k") continue;
        if ("prqPRQ".includes(piece)) return false;
        minors.push({ type: typeOf(piece), shade: ((sq >> 4) + (sq & 7)) % 2 });
      }
      if (minors.length <= 1) return true;
      return minors.every((minor) => minor.type === "b" && minor.shade === minors[0].shade);
    }

    outcome() {
      const legal = this.moves();
      if (!legal.length) {
        return this.inCheck()
          ? { over: true, reason: "checkmate", winner: other(this.turn), legal }
          : { over: true, reason: "stalemate", legal };
      }
      if (this.half >= 100) return { over: true, reason: "fifty", legal };
      const current = this.positions[this.positions.length - 1];
      if (this.positions.filter((key) => key === current).length >= 3) return { over: true, reason: "repetition", legal };
      if (this.insufficientMaterial()) return { over: true, reason: "material", legal };
      return { over: false, legal };
    }

    sanBase(move, legal) {
      let text;
      if (move.flag === "k") text = "O-O";
      else if (move.flag === "q") text = "O-O-O";
      else if (typeOf(move.piece) === "p") {
        text = move.captured ? `${squareName(move.from)[0]}x${squareName(move.to)}` : squareName(move.to);
        if (move.promotion) text += `=${move.promotion.toUpperCase()}`;
      } else {
        text = typeOf(move.piece).toUpperCase();
        const rivals = legal.filter((m) => m.to === move.to && m.piece === move.piece && m.from !== move.from);
        if (rivals.length) {
          const from = squareName(move.from);
          const sameFile = rivals.some((m) => (m.from & 7) === (move.from & 7));
          const sameRank = rivals.some((m) => (m.from >> 4) === (move.from >> 4));
          text += !sameFile ? from[0] : !sameRank ? from[1] : from;
        }
        if (move.captured) text += "x";
        text += squareName(move.to);
      }
      return text;
    }

    san(move, legal = this.moves()) {
      const text = this.sanBase(move, legal);
      this.make(move);
      const check = this.inCheck();
      const mate = check && this.moves().length === 0;
      this.undo();
      return text + (mate ? "#" : check ? "+" : "");
    }

    perft(depth) {
      if (depth === 0) return 1;
      const legal = this.moves();
      if (depth === 1) return legal.length;
      let nodes = 0;
      for (const move of legal) {
        this.make(move);
        nodes += this.perft(depth - 1);
        this.undo();
      }
      return nodes;
    }
  }

  /* ---------- Bot-me: evaluation and search ---------- */

  const VALUE = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
  // Piece-square tables from White's side (first row = rank 8).
  const PST = {
    p: [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
    n: [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
    b: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
    r: [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
    q: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
    k: [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, -10, 0, -15, 30, 20],
    kEnd: [-50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50]
  };
  const MATE = 100000;

  // Which side bot-me is playing, so David's habits only shape his own moves.
  let habitsFor = null;

  function evaluate(game) {
    const board = game.board;
    let pieces = 0;
    let queens = 0;
    for (let sq = 0; sq < 128; sq += 1) {
      if (sq & 0x88) { sq += 7; continue; }
      const piece = board[sq];
      if (piece && "nbrqNBRQ".includes(piece)) pieces += VALUE[typeOf(piece)];
      if (piece === "q" || piece === "Q") queens += 1;
    }
    const endgame = pieces <= 2600;
    let score = 0;
    for (let sq = 0; sq < 128; sq += 1) {
      if (sq & 0x88) { sq += 7; continue; }
      const piece = board[sq];
      if (!piece) continue;
      const type = typeOf(piece);
      const white = colorOf(piece) === WHITE;
      const index = (white ? sq >> 4 : 7 - (sq >> 4)) * 8 + (sq & 7);
      const table = type === "k" ? (endgame ? PST.kEnd : PST.k) : PST[type];
      const value = VALUE[type] + table[index];
      score += white ? value : -value;
    }
    if (habitsFor) {
      // In his games both queens come off in almost half of them, and as Black he castles long more than short.
      const sign = habitsFor === WHITE ? 1 : -1;
      if (!queens) score += sign * 20;
      if (habitsFor === BLACK && (game.kings.b === 1 || game.kings.b === 2)) score -= 35;
    }
    return game.turn === WHITE ? score : -score;
  }

  function orderMoves(moves) {
    const weight = (move) => (move.captured ? VALUE[typeOf(move.captured)] * 10 - VALUE[typeOf(move.piece)] : 0) + (move.promotion ? VALUE[move.promotion] : 0);
    return moves.sort((a, b) => weight(b) - weight(a));
  }

  function quiesce(game, alpha, beta, depth) {
    const stand = evaluate(game);
    if (stand >= beta) return beta;
    if (stand > alpha) alpha = stand;
    if (depth >= 4) return alpha;
    for (const move of orderMoves(game.moves(true))) {
      game.make(move);
      const score = -quiesce(game, -beta, -alpha, depth + 1);
      game.undo();
      if (score >= beta) return beta;
      if (score > alpha) alpha = score;
    }
    return alpha;
  }

  function search(game, depth, alpha, beta, ply) {
    if (depth === 0) return quiesce(game, alpha, beta, 0);
    const legal = game.moves();
    if (!legal.length) return game.inCheck() ? -MATE + ply : 0;
    for (const move of orderMoves(legal)) {
      game.make(move);
      const score = -search(game, depth - 1, -beta, -alpha, ply + 1);
      game.undo();
      if (score >= beta) return beta;
      if (score > alpha) alpha = score;
    }
    return alpha;
  }

  // Roughly 1200: looks two moves ahead (plus captures), likes good-enough moves
  // as much as the best one, and now and then plays something a bit worse.
  // In time trouble ("quick") it only checks its own move plus captures, like a flustered human.
  function engineMove(game, legal, style = {}) {
    habitsFor = game.turn;
    const scored = legal.map((move) => {
      game.make(move);
      let score;
      if (!style.quick) score = -search(game, 1, -Infinity, Infinity, 1);
      else if (game.moves().length) score = -quiesce(game, -Infinity, Infinity, 0);
      else score = game.inCheck() ? MATE - 1 : 0;
      game.undo();
      return { move, score };
    }).sort((a, b) => b.score - a.score);
    const best = scored[0].score;
    if (best > MATE / 2) return scored[0].move;
    const careless = Math.random() < (style.careless ?? 0.12);
    const pool = scored.filter((entry) => entry.score >= best - (careless ? 160 : 35) && entry.score > -MATE / 2);
    if (!pool.length) return scored[0].move;
    if (careless) return pool[Math.floor(Math.random() * pool.length)].move;
    // Better moves are likelier, but anything close to the best can still happen.
    const weights = pool.map((entry) => Math.exp((entry.score - best) / 20));
    let roll = Math.random() * weights.reduce((sum, weight) => sum + weight, 0);
    for (let i = 0; i < pool.length; i += 1) {
      roll -= weights[i];
      if (roll <= 0) return pool[i].move;
    }
    return pool[0].move;
  }

  /* ---------- David's clock habits ---------- */

  // From his October to December games (469 at 10+0, 81 at 3+0, 593 at 1+0).
  // times: seconds he spent per move, as points spread from fast to slow (2%, 10%, 20% … 90%, 98%).
  //   Row 0 is moves 2 to 8. Rows 1 to 5 are later moves with over 75%, 50–75%, 25–50%, 10–25% and under 10% of his time left.
  // premove: how often bot-me lines up a premove in each of those five time-left bands.
  //   "recapture" is when you can take the piece it just moved and it expects you to; "other" is any other move.
  //   His real premoves: about 1 in 10 recaptures in bullet, and more of everything once he's down to his last few seconds.
  const CLOCK_HABITS = {
    600: {
      times: [
        [0.8, 1.3, 1.7, 2.2, 2.7, 3.4, 4.2, 5.5, 7.5, 11.6, 26.9],
        [0.8, 1.6, 2.2, 2.8, 3.5, 4.4, 5.7, 7.4, 10.0, 15.4, 30.3],
        [0.7, 1.4, 2.0, 2.6, 3.3, 4.1, 5.4, 7.1, 9.7, 15.3, 31.5],
        [0.7, 1.4, 1.9, 2.5, 3.1, 3.9, 4.9, 6.8, 9.6, 15.0, 31.5],
        [0.9, 1.4, 1.9, 2.2, 2.8, 3.2, 4.1, 5.6, 7.7, 13.2, 22.8],
        [0.2, 0.7, 1.3, 1.5, 1.8, 2.2, 2.4, 2.8, 3.4, 4.6, 16.2]
      ],
      premove: { recapture: [0.075, 0.048, 0.029, 0.03, 0.03], other: [0.012, 0.01, 0.012, 0.015, 0.26] },
      careless: 0.12
    },
    180: {
      times: [
        [0.5, 0.8, 1.1, 1.4, 1.7, 2.0, 2.4, 3.2, 4.2, 5.9, 11.9],
        [0.6, 1.1, 1.5, 1.8, 2.3, 2.8, 3.5, 4.3, 5.8, 8.6, 17.9],
        [0.8, 1.2, 1.5, 1.9, 2.3, 2.7, 3.3, 4.1, 5.5, 8.3, 15.4],
        [0.6, 1.0, 1.4, 1.7, 2.1, 2.6, 3.1, 3.9, 5.0, 7.5, 15.3],
        [0.3, 1.0, 1.3, 1.6, 2.0, 2.4, 3.0, 3.8, 4.8, 6.3, 11.1],
        [0.2, 0.6, 0.8, 1.0, 1.2, 1.4, 1.6, 1.9, 2.4, 3.4, 7.0]
      ],
      premove: { recapture: [0.14, 0.12, 0.09, 0.1, 0.1], other: [0.028, 0.004, 0.003, 0.037, 0.15] },
      careless: 0.16
    },
    60: {
      times: [
        [0.3, 0.7, 0.9, 1.1, 1.2, 1.4, 1.6, 1.9, 2.3, 3.0, 4.9],
        [0.6, 0.8, 1.1, 1.3, 1.4, 1.6, 1.9, 2.2, 2.7, 3.6, 5.6],
        [0.4, 0.9, 1.1, 1.3, 1.5, 1.7, 2.0, 2.3, 2.8, 3.8, 6.0],
        [0.3, 0.7, 0.9, 1.1, 1.3, 1.5, 1.8, 2.1, 2.6, 3.4, 5.8],
        [0.2, 0.4, 0.7, 0.9, 1.1, 1.2, 1.4, 1.7, 2.0, 2.5, 4.3],
        [0.2, 0.2, 0.4, 0.6, 0.7, 0.9, 1.1, 1.3, 1.5, 2.0, 3.0]
      ],
      premove: { recapture: [0.103, 0.092, 0.089, 0.108, 0.1], other: [0.029, 0.009, 0.033, 0.11, 0.17] },
      careless: 0.2
    }
  };

  // Which time-left band a clock is in: 0 = over 75% left … 4 = under 10%.
  const timeBand = (base, left) => Math.max(0, [0.75, 0.5, 0.25, 0.1, 0].findIndex((share) => left >= base * share));

  // How long bot-me spends on a move, in milliseconds: a random pick from how long David takes in the same spot.
  function thinkTime(base, left, moveNumber) {
    const times = CLOCK_HABITS[base / 1000].times;
    const row = moveNumber <= 8 ? times[0] : times[1 + timeBand(base, left)];
    // The points sit at 2%, 10%, 20% … 90%, 98% of his moves; pick a spot between them.
    const at = Math.min(0.98, Math.max(0.02, Math.random()));
    const i = at < 0.1 ? 0 : Math.min(9, Math.floor(at * 10));
    const from = i === 0 ? 0.02 : i / 10;
    const to = i === 9 ? 0.98 : (i + 1) / 10;
    return (row[i] + (row[i + 1] - row[i]) * (at - from) / (to - from)) * 1000;
  }

  // Can this side still checkmate? (Losing on time against a lone king, or king and one minor piece, is a draw.)
  function canMate(game, color) {
    let minors = 0;
    for (let sq = 0; sq < 128; sq += 1) {
      if (sq & 0x88) { sq += 7; continue; }
      const piece = game.board[sq];
      if (!piece || colorOf(piece) !== color) continue;
      const type = typeOf(piece);
      if (type === "p" || type === "r" || type === "q") return true;
      if (type === "n" || type === "b") minors += 1;
    }
    return minors > 1;
  }

  /* ---------- David's openings ---------- */

  // "as" is the side bot-me plays in that line; "at" is the ply where the name starts to apply.
  // Hand-written lines: what David said he plays where his recent games say little.
  const BOOK_LINES = [
    // As Black against 1.d4 (and friends): the Nimzo-Indian.
    { as: BLACK, at: 6, name: "Nimzo-Indian Defence", moves: "d2d4 g8f6 c2c4 e7e6 b1c3 f8b4 e2e3 e8g8 f1d3 d7d5 g1f3 c7c5 e1g1 b8c6" },
    { as: BLACK, at: 6, name: "Nimzo-Indian Defence", moves: "d2d4 g8f6 c2c4 e7e6 b1c3 f8b4 e2e3 e8g8 g1f3 d7d5 f1d3 c7c5" },
    { as: BLACK, at: 6, name: "Nimzo-Indian Defence", moves: "d2d4 g8f6 c2c4 e7e6 b1c3 f8b4 e2e3 e8g8 g1e2 d7d5" },
    { as: BLACK, at: 6, name: "Nimzo-Indian Defence: Classical", moves: "d2d4 g8f6 c2c4 e7e6 b1c3 f8b4 d1c2 e8g8 a2a3 b4c3 c2c3 b7b6" },
    { as: BLACK, at: 6, name: "Nimzo-Indian Defence: Sämisch", moves: "d2d4 g8f6 c2c4 e7e6 b1c3 f8b4 a2a3 b4c3 b2c3 c7c5" },
    { as: BLACK, at: 6, name: "Nimzo-Indian Defence", moves: "d2d4 g8f6 c2c4 e7e6 b1c3 f8b4 g1f3 c7c5" },
    { as: BLACK, at: 6, name: "Nimzo-Indian Defence: Leningrad", moves: "d2d4 g8f6 c2c4 e7e6 b1c3 f8b4 c1g5 h7h6 g5h4 c7c5" },
    { as: BLACK, at: 6, name: "Nimzo-Indian Defence", moves: "d2d4 g8f6 c2c4 e7e6 b1c3 f8b4 f2f3 d7d5" },
    { as: BLACK, at: 6, name: "Nimzo-Indian Defence", moves: "d2d4 g8f6 c2c4 e7e6 b1c3 f8b4 d1b3 c7c5" },
    { as: BLACK, at: 6, name: "Queen’s Gambit Declined", moves: "d2d4 g8f6 c2c4 e7e6 g1f3 d7d5 b1c3 f8e7" },
    { as: BLACK, at: 5, name: "Catalan Opening", moves: "d2d4 g8f6 c2c4 e7e6 g2g3 d7d5 f1g2 f8e7" },
    { as: BLACK, at: 6, name: "Bogo-Indian Defence", moves: "d2d4 g8f6 g1f3 e7e6 c2c4 f8b4" },
    // Against the London: ...c5 Benoni style after 1...Nf6, or the ...h5 trap after 1...d5.
    { as: BLACK, at: 4, name: "London System, Benoni style", moves: "d2d4 g8f6 c1f4 c7c5 d4d5 d7d6 b1c3 g7g6 e2e4 f8g7" },
    { as: BLACK, at: 4, name: "London System, Benoni style", moves: "d2d4 g8f6 c1f4 c7c5 d4d5 d7d6 e2e4 g7g6 b1c3 f8g7" },
    { as: BLACK, at: 4, name: "London System, Benoni style", moves: "d2d4 g8f6 c1f4 c7c5 d4d5 d7d6 g1f3 g7g6" },
    { as: BLACK, at: 4, name: "London System, Benoni style", moves: "d2d4 g8f6 c1f4 c7c5 e2e3 d8b6" },
    { as: BLACK, at: 4, name: "London System, Benoni style", moves: "d2d4 g8f6 c1f4 c7c5 c2c3 c5d4 c3d4 d8b6" },
    { as: BLACK, at: 4, name: "London System, Benoni style", moves: "d2d4 g8f6 c1f4 c7c5 g1f3 c5d4 f3d4 d7d6" },
    // The ...h5 trap: bait e5, then the pawns chase the bishop until it has nowhere to go.
    { as: BLACK, at: 4, weight: 0.6, name: "London System: the …h5 trap", moves: "d2d4 d7d5 c1f4 h7h5 e2e3 e7e5 f4e5 f7f6 e5g3 h5h4 g3f4 g7g5" },
    { as: BLACK, at: 4, weight: 0.6, name: "London System: the …h5 trap", moves: "d2d4 d7d5 c1f4 h7h5 e2e3 e7e5 f4e5 f7f6 e5f4 g7g5 f4g3 h5h4" },
    { as: BLACK, at: 4, weight: 0.6, name: "London System: the …h5 trap", moves: "d2d4 d7d5 c1f4 h7h5 e2e3 e7e5 f4e5 f7f6 e5g3 h5h4 g3h4 h8h4" },
    { as: BLACK, at: 4, weight: 0.6, name: "London System: the …h5 trap", moves: "d2d4 d7d5 c1f4 h7h5 e2e3 e7e5 d4e5 g7g5 f4g3 h5h4" },
    { as: BLACK, at: 4, weight: 0.6, name: "London System: the …h5 trap", moves: "d2d4 d7d5 c1f4 h7h5 c2c4 e7e5 f4e5 f7f6 e5g3 h5h4 g3f4 g7g5" },
    { as: BLACK, at: 4, weight: 0.6, name: "London System: the …h5 trap", moves: "d2d4 d7d5 c1f4 h7h5 e2e4 e7e5 f4e5 f7f6 e5g3 h5h4 g3f4 g7g5" },
    // 1...d5 when White isn't playing the London.
    { as: BLACK, at: 4, weight: 0.6, name: "Queen’s Gambit Declined", moves: "d2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c1g5 f8e7" },
    { as: BLACK, at: 8, weight: 0.6, name: "Queen’s Gambit Declined: Ragozin", moves: "d2d4 d7d5 c2c4 e7e6 b1c3 g8f6 g1f3 f8b4" },
    { as: BLACK, at: 8, weight: 0.6, name: "Queen’s Gambit Declined: Ragozin", moves: "d2d4 d7d5 c2c4 e7e6 g1f3 g8f6 b1c3 f8b4" },
    { as: BLACK, at: 4, weight: 0.6, name: "Queen’s Gambit Declined", moves: "d2d4 d7d5 c2c4 e7e6 c4d5 e6d5" },
    { as: BLACK, at: 5, weight: 0.6, name: "London System", moves: "d2d4 d7d5 g1f3 g8f6 c1f4 c7c5" },
    { as: BLACK, at: 3, name: "Trompowsky Attack", moves: "d2d4 g8f6 c1g5 e7e6 e2e4 h7h6" },
    { as: BLACK, at: 1, name: "English Opening", moves: "c2c4 g8f6 b1c3 e7e6 d2d4 f8b4" },
    // Against the Sicilian: the surprise 2.a3 (Mengarini), then b4.
    { as: WHITE, at: 3, name: "Sicilian Defence: Mengarini Variation", moves: "e2e4 c7c5 a2a3 b8c6 b2b4 c5b4 a3b4 c6b4 d2d4" },
    { as: WHITE, at: 3, name: "Sicilian Defence: Mengarini Variation", moves: "e2e4 c7c5 a2a3 b8c6 b2b4 c5b4 a3b4 c6b4 c2c3 b4c6 d2d4" },
    { as: WHITE, at: 3, name: "Sicilian Defence: Mengarini Variation", moves: "e2e4 c7c5 a2a3 d7d6 b2b4 c5b4 a3b4" },
    { as: WHITE, at: 3, name: "Sicilian Defence: Mengarini Variation", moves: "e2e4 c7c5 a2a3 e7e6 b2b4 c5b4 a3b4" },
    { as: WHITE, at: 3, name: "Sicilian Defence: Mengarini Variation", moves: "e2e4 c7c5 a2a3 g7g6 b2b4 c5b4 a3b4" },
    { as: WHITE, at: 3, name: "Sicilian Defence: Mengarini Variation", moves: "e2e4 c7c5 a2a3 a7a6 b2b4 c5b4 a3b4" },
  ];

  // From David's chess.com games, October to December 2026: [side, games, moves (SAN), first ply that counts].
  // A move only made it in if he played it at least twice from a position he reached at least three times.
  const GAME_LINES = [
    ["b", 4, "Nc3 d5"],
    ["b", 2, "Nc3 e5"],
    ["b", 9, "Nf3 d5"],
    ["b", 2, "Nf3 d5 d4 Nc6"],
    ["b", 5, "Nf3 d5 e4 dxe4"],
    ["b", 2, "Nf3 d5 e4 dxe4 Ne5 Qd5"],
    ["b", 1, "Nf3 d5 g3 Nc6"],
    ["b", 2, "Nf3 d5 g3 Nc6 Bg2 Nf6"],
    ["b", 4, "b3 d5"],
    ["b", 2, "b3 e5"],
    ["b", 2, "c3 d5"],
    ["b", 2, "d3 d5"],
    ["b", 1, "d3 d5 e4 dxe4 dxe4 Qxd1+"],
    ["b", 2, "d3 d5 e4 dxe4 dxe4 Qxd1+ Kxd1 Nf6"],
    ["b", 3, "d4 Nf6 e3 d5", 2],
    ["b", 2, "d4 Nf6 e3 e6", 2],
    ["b", 4, "d4 d5 Nc3 Nc6", 2],
    ["b", 3, "d4 d5 Nc3 e6", 2],
    ["b", 2, "d4 d5 Nf3 Nc6", 2],
    ["b", 3, "d4 d5 Nf3 Nf6", 2],
    ["b", 2, "d4 d5 c3 Nc6", 2],
    ["b", 2, "d4 d5 c3 Nf6", 2],
    ["b", 6, "d4 d5 e3 Nc6", 2],
    ["b", 5, "d4 d5 e3 Nf6", 2],
    ["b", 4, "d4 d5 e4 dxe4", 2],
    ["b", 12, "e3 d5"],
    ["b", 3, "e3 d5 c3 e5"],
    ["b", 3, "e3 d5 d4 Nc6"],
    ["b", 2, "e3 d5 d4 e5"],
    ["b", 2, "e3 e5"],
    ["b", 2, "e4 c6"],
    ["b", 14, "e4 d5"],
    ["b", 5, "e4 d5 Bc4 dxc4"],
    ["b", 4, "e4 d5 Bd3 dxe4 Bxe4 Nf6"],
    ["b", 2, "e4 d5 Bd3 dxe4 Bxe4 Nf6 Bd3 Nc6"],
    ["b", 6, "e4 d5 Nc3 Nf6"],
    ["b", 2, "e4 d5 Nc3 dxe4"],
    ["b", 4, "e4 d5 Nc3 dxe4 Nxe4 Bf5"],
    ["b", 6, "e4 d5 Nc3 dxe4 Nxe4 Nf6"],
    ["b", 2, "e4 d5 Nc3 dxe4 Nxe4 Nf6 Nxf6+ exf6"],
    ["b", 1, "e4 d5 Nc3 dxe4 Nxe4 Nf6 d3 Nxe4"],
    ["b", 1, "e4 d5 Nc3 dxe4 Nxe4 Nf6 d3 Nxe4 dxe4 Qxd1+"],
    ["b", 2, "e4 d5 Nc3 dxe4 Nxe4 Nf6 d3 Nxe4 dxe4 Qxd1+ Kxd1 Nc6"],
    ["b", 9, "e4 d5 Nf3 dxe4"],
    ["b", 2, "e4 d5 Nf3 dxe4 Nd4 Qxd4"],
    ["b", 2, "e4 d5 Nf3 dxe4 Nd4 e5"],
    ["b", 2, "e4 d5 Nf3 dxe4 Ne5 Be6"],
    ["b", 4, "e4 d5 Nf3 dxe4 Ne5 Nc6"],
    ["b", 2, "e4 d5 Nf3 dxe4 Ne5 Nf6"],
    ["b", 2, "e4 d5 Nf3 dxe4 Ne5 f6"],
    ["b", 4, "e4 d5 Nf3 dxe4 Ne5 f6 Qh5+ g6"],
    ["b", 3, "e4 d5 Nf3 dxe4 Ng1 Nf6"],
    ["b", 9, "e4 d5 Nf3 dxe4 Ng5 Nf6"],
    ["b", 3, "e4 d5 Nf3 dxe4 Ng5 e5"],
    ["b", 2, "e4 d5 Nf3 dxe4 Ng5 e5 Nxe4 Nc6"],
    ["b", 3, "e4 d5 Nf3 dxe4 Ng5 f6"],
    ["b", 2, "e4 d5 Nf3 dxe4 Ng5 f6 Nxe4 Bf5"],
    ["b", 2, "e4 d5 Qf3 Nf6"],
    ["b", 3, "e4 d5 Qf3 dxe4"],
    ["b", 4, "e4 d5 Qf3 dxe4 Qxe4 Nf6"],
    ["b", 3, "e4 d5 Qf3 dxe4 Qxe4 Nf6 Qf3 Bg4"],
    ["b", 7, "e4 d5 Qh5 Nf6"],
    ["b", 4, "e4 d5 d3 dxe4"],
    ["b", 2, "e4 d5 d3 dxe4 dxe4 Qd2+"],
    ["b", 2, "e4 d5 d3 dxe4 dxe4 Qxd1+ Kxd1 Nc6"],
    ["b", 2, "e4 d5 d3 dxe4 dxe4 Qxd1+ Kxd1 Nf6"],
    ["b", 4, "e4 d5 d4 dxe4"],
    ["b", 7, "e4 d5 d4 dxe4 Nc3 Nf6"],
    ["b", 2, "e4 d5 d4 dxe4 f3 exf3"],
    ["b", 2, "e4 d5 d4 e5"],
    ["b", 4, "e4 d5 e5 Nc6"],
    ["b", 1, "e4 d5 e5 Nc6 Nf3 f6"],
    ["b", 4, "e4 d5 e5 Nc6 Nf3 f6 d4 fxe5"],
    ["b", 3, "e4 d5 e5 Nc6 Nf3 f6 exf6 Nxf6"],
    ["b", 4, "e4 d5 e5 Nc6 d4 f6"],
    ["b", 3, "e4 d5 e5 Nc6 d4 f6 Nf3 fxe5"],
    ["b", 6, "e4 d5 e5 c5"],
    ["b", 2, "e4 d5 e5 c5 Nf3 Bg4"],
    ["b", 3, "e4 d5 e5 c5 Nf3 Nc6"],
    ["b", 3, "e4 d5 e5 c5 d4 Nc6"],
    ["b", 2, "e4 d5 e5 c5 d4 c4"],
    ["b", 3, "e4 d5 e5 f6"],
    ["b", 4, "e4 d5 e5 f6 exf6 Nxf6"],
    ["b", 12, "e4 d5 exd5 Qxd5"],
    ["b", 13, "e4 d5 exd5 Qxd5 Nc3 Qd6"],
    ["b", 3, "e4 d5 exd5 Qxd5 Nc3 Qd6 Bb5+ c6"],
    ["b", 4, "e4 d5 exd5 Qxd5 Nc3 Qd6 Bc4 Be6"],
    ["b", 2, "e4 d5 exd5 Qxd5 Nc3 Qd6 Be2 Bf5"],
    ["b", 2, "e4 d5 exd5 Qxd5 Nc3 Qd6 Be2 Nc6 Nf3 Nf6"],
    ["b", 2, "e4 d5 exd5 Qxd5 Nc3 Qd6 Be2 Nc6 Nf3 Nf6 d4 Bg4"],
    ["b", 4, "e4 d5 exd5 Qxd5 Nc3 Qd6 Nb5 Qd8"],
    ["b", 3, "e4 d5 exd5 Qxd5 Nc3 Qd6 Nb5 Qe6+"],
    ["b", 3, "e4 d5 exd5 Qxd5 Nc3 Qd6 Nf3 Bg4"],
    ["b", 9, "e4 d5 exd5 Qxd5 Nc3 Qd6 Nf3 Nc6"],
    ["b", 4, "e4 d5 exd5 Qxd5 Nc3 Qd6 Nf3 Nc6 Bb5 Bd7"],
    ["b", 4, "e4 d5 exd5 Qxd5 Nc3 Qd6 Nf3 Nc6 Bb5 Nf6"],
    ["b", 2, "e4 d5 exd5 Qxd5 Nc3 Qd6 Nf3 Nc6 Bc4 Nf6"],
    ["b", 3, "e4 d5 exd5 Qxd5 Nc3 Qd6 Nf3 Nc6 Nb5 Qd8"],
    ["b", 2, "e4 d5 exd5 Qxd5 Nc3 Qd6 Nf3 Nc6 d3 Nf6"],
    ["b", 6, "e4 d5 exd5 Qxd5 Nc3 Qd6 Nf3 Nc6 d4 Nf6"],
    ["b", 8, "e4 d5 exd5 Qxd5 Nc3 Qd6 Nf3 Nf6"],
    ["b", 3, "e4 d5 exd5 Qxd5 Nc3 Qd6 Nf3 Nf6 d4 Nc6"],
    ["b", 2, "e4 d5 exd5 Qxd5 Nc3 Qd6 Nf3 Nf6 d4 c6"],
    ["b", 2, "e4 d5 exd5 Qxd5 Nc3 Qd6 Nf3 Nf6 d4 c6 Bg5 Nbd7"],
    ["b", 2, "e4 d5 exd5 Qxd5 Nc3 Qd6 Qf3 Nf6"],
    ["b", 5, "e4 d5 exd5 Qxd5 Nc3 Qd6 d3 Nc6"],
    ["b", 2, "e4 d5 exd5 Qxd5 Nc3 Qd6 d3 Nf6"],
    ["b", 4, "e4 d5 exd5 Qxd5 Nc3 Qd6 d4 Nc6"],
    ["b", 3, "e4 d5 exd5 Qxd5 Nc3 Qd6 d4 Nf6"],
    ["b", 5, "e4 d5 exd5 Qxd5 Nc3 Qd6 d4 Nf6 Nf3 c6"],
    ["b", 2, "e4 d5 exd5 Qxd5 Nc3 Qd6 d4 e5"],
    ["b", 2, "e4 d5 exd5 Qxd5 Nc3 Qe6+"],
    ["b", 3, "e4 d5 exd5 Qxd5 Nc3 Qe6+ Be2 Nc6"],
    ["b", 2, "e4 d5 exd5 Qxd5 Nc3 Qe6+ Be2 Qe5"],
    ["b", 2, "e4 d5 exd5 Qxd5 Nc3 Qe6+ Nge2 Nf6"],
    ["b", 4, "e4 d5 exd5 Qxd5 Nf3 Qd6"],
    ["b", 2, "e4 d5 exd5 Qxd5 Nf3 Qd6 Bc4 Be6"],
    ["b", 3, "e4 d5 exd5 Qxd5 Nf3 Qd6 Nc3 Nc6"],
    ["b", 2, "e4 d5 exd5 Qxd5 Nf3 Qe6+"],
    ["b", 2, "e4 d5 exd5 Qxd5 Qf3 Qxf3"],
    ["b", 2, "e4 d5 exd5 Qxd5 c4 Qd6"],
    ["b", 2, "e4 d5 exd5 Qxd5 d4 Nc6"],
    ["b", 5, "e4 d5 exd5 Qxd5 d4 Qd6"],
    ["b", 2, "e4 d5 exd5 Qxd5 d4 e5"],
    ["b", 2, "e4 d5 f3 Nf6"],
    ["b", 1, "e4 d5 f3 dxe4"],
    ["b", 5, "e4 d5 f3 dxe4 fxe4 Nf6"],
    ["b", 2, "e4 d5 f4 dxe4"],
    ["b", 11, "e4 e5"],
    ["b", 2, "e4 e5 Nc3 Nc6"],
    ["b", 2, "e4 e5 Nc3 Nf6"],
    ["b", 7, "e4 e5 Nf3 Nc6"],
    ["b", 4, "e4 e5 Nf3 d6"],
    ["b", 2, "e4 e5 d3 Nf6"],
    ["b", 4, "e4 g5"],
    ["b", 3, "e4 g5 Nf3 g4"],
    ["b", 3, "g3 d5"],
    ["b", 2, "g3 d5 Bg2 Nf6"],
    ["b", 3, "g3 d5 Bg2 e5"],
    ["w", 6, "d4"],
    ["w", 43, "e4"],
    ["w", 2, "e4 Nc6 Nc3"],
    ["w", 5, "e4 Nc6 Nf3"],
    ["w", 3, "e4 Nc6 d4"],
    ["w", 5, "e4 Nf6 Nc3"],
    ["w", 3, "e4 Nf6 Nc3 d5 exd5 Nxd5 Nxd5 Qxd5 b3"],
    ["w", 4, "e4 Nf6 e5"],
    ["w", 3, "e4 a5 d4"],
    ["w", 3, "e4 b6 d4"],
    ["w", 2, "e4 c6 Nf3"],
    ["w", 2, "e4 c6 d4"],
    ["w", 3, "e4 c6 d4 d5 Nc3"],
    ["w", 2, "e4 c6 d4 d5 Nc3 Nf6 e5"],
    ["w", 5, "e4 c6 d4 d5 Nc3 dxe4 Bc4"],
    ["w", 2, "e4 c6 d4 d5 Nc3 dxe4 Nxe4"],
    ["w", 3, "e4 c6 d4 d5 Nd2"],
    ["w", 3, "e4 c6 d4 d5 Nd2 dxe4 Nxe4"],
    ["w", 2, "e4 c6 d4 d5 e5"],
    ["w", 2, "e4 d5 e5"],
    ["w", 5, "e4 d5 exd5"],
    ["w", 4, "e4 d5 exd5 Nf6 Nc3"],
    ["w", 1, "e4 d5 exd5 Nf6 Nc3 Nxd5 Nxd5"],
    ["w", 3, "e4 d5 exd5 Nf6 Nc3 Nxd5 Nxd5 Qxd5 b3"],
    ["w", 8, "e4 d5 exd5 Qxd5 Nc3"],
    ["w", 5, "e4 d5 exd5 Qxd5 Nc3 Qa5 b4"],
    ["w", 2, "e4 d5 exd5 Qxd5 Nc3 Qa5 b4 Qxb4 Nb5"],
    ["w", 6, "e4 d5 exd5 Qxd5 Nc3 Qa5 b4 Qxb4 Nd5"],
    ["w", 3, "e4 d5 exd5 Qxd5 Nc3 Qa5 b4 Qxb4 Nd5 Qe4+ Ne3"],
    ["w", 2, "e4 d5 exd5 Qxd5 Nc3 Qa5 b4 Qxb4 Nd5 Qe4+ Ne3 Nc6 f3"],
    ["w", 3, "e4 d5 exd5 Qxd5 Nc3 Qd8 Bb5+"],
    ["w", 2, "e4 d5 exd5 Qxd5 Nc3 Qd8 Bc4"],
    ["w", 5, "e4 d5 exd5 Qxd5 Nc3 Qd8 Nf3"],
    ["w", 4, "e4 d5 exd5 Qxd5 Nc3 Qd8 Nf3 Nf6 d4"],
    ["w", 6, "e4 d5 exd5 Qxd5 Nc3 Qd8 d4"],
    ["w", 6, "e4 d5 exd5 Qxd5 Nc3 Qe5+ Be2"],
    ["w", 3, "e4 d5 exd5 Qxd5 Nc3 Qe6+ Be2"],
    ["w", 2, "e4 d5 exd5 Qxd5 Nc3 Qe6+ Nge2"],
    ["w", 2, "e4 d5 exd5 e6 Nc3"],
    ["w", 9, "e4 d6 d4"],
    ["w", 3, "e4 d6 d4 Nf6 Nc3"],
    ["w", 2, "e4 d6 d4 Nf6 Nd2"],
    ["w", 2, "e4 d6 d4 Nf6 e5"],
    ["w", 2, "e4 d6 d4 Nf6 e5 dxe5 dxe5"],
    ["w", 3, "e4 d6 d4 e5 d5"],
    ["w", 2, "e4 e5 Nc3"],
    ["w", 6, "e4 e5 Ne2"],
    ["w", 2, "e4 e5 Ne2 Nf6 f4"],
    ["w", 2, "e4 e5 Ne2 Nf6 f4 Nc6 fxe5"],
    ["w", 2, "e4 e5 Ne2 Nf6 f4 Nc6 fxe5 Nxe5 d4"],
    ["w", 3, "e4 e5 Ne2 Nf6 f4 exf4 Nxf4"],
    ["w", 3, "e4 e5 Ne2 Nf6 f4 exf4 Nxf4 Nxe4 Qe2"],
    ["w", 2, "e4 e5 Ne2 d6 Nbc3"],
    ["w", 22, "e4 e5 Nf3"],
    ["w", 3, "e4 e5 Nf3 Bb4 c3"],
    ["w", 5, "e4 e5 Nf3 Bc5 c3"],
    ["w", 2, "e4 e5 Nf3 Bc5 d4"],
    ["w", 6, "e4 e5 Nf3 Nc6 Bc4"],
    ["w", 6, "e4 e5 Nf3 Nc6 Nc3"],
    ["w", 13, "e4 e5 Nf3 Nc6 c3"],
    ["w", 2, "e4 e5 Nf3 Nc6 c3 Bc5 d4"],
    ["w", 3, "e4 e5 Nf3 Nc6 c3 Bc5 d4 Bd6 d5"],
    ["w", 2, "e4 e5 Nf3 Nc6 c3 Bc5 d4 Nf6 dxc5"],
    ["w", 2, "e4 e5 Nf3 Nc6 c3 Bc5 d4 Nf6 dxc5 Nxe4 Qa4"],
    ["w", 2, "e4 e5 Nf3 Nc6 c3 Bc5 d4 exd4 Nxd4"],
    ["w", 4, "e4 e5 Nf3 Nc6 c3 Bc5 d4 exd4 Nxd4 Nxd4 cxd4"],
    ["w", 4, "e4 e5 Nf3 Nc6 c3 Bc5 d4 exd4 cxd4"],
    ["w", 3, "e4 e5 Nf3 Nc6 c3 Bc5 d4 exd4 cxd4 Bb4+ Bd2"],
    ["w", 4, "e4 e5 Nf3 Nc6 c3 Bc5 d4 exd4 cxd4 Bb4+ Bd2 Bxd2+ Nbxd2"],
    ["w", 4, "e4 e5 Nf3 Nc6 c3 Bc5 d4 exd4 cxd4 Bb6 d5"],
    ["w", 2, "e4 e5 Nf3 Nc6 c3 Bc5 d4 exd4 cxd4 Bb6 d5 Nce7 Nc3"],
    ["w", 3, "e4 e5 Nf3 Nc6 c3 Bc5 d4 exd4 cxd4 Bb6 e5"],
    ["w", 3, "e4 e5 Nf3 Nc6 c3 Bc5 d4 exd4 cxd4 Nxd4 Nxd4"],
    ["w", 5, "e4 e5 Nf3 Nc6 c3 Nf6 d4"],
    ["w", 4, "e4 e5 Nf3 Nc6 c3 Nf6 d4 Bc5 dxc5"],
    ["w", 3, "e4 e5 Nf3 Nc6 c3 Nf6 d4 Bd6 d5"],
    ["w", 2, "e4 e5 Nf3 Nc6 c3 Nf6 d4 Bd6 d5 Ne7 Bg5"],
    ["w", 4, "e4 e5 Nf3 Nc6 c3 Nf6 d4 Nxe4 Nxe5 Nxe5 dxe5"],
    ["w", 3, "e4 e5 Nf3 Nc6 c3 Nf6 d4 d5 exd5"],
    ["w", 2, "e4 e5 Nf3 Nc6 c3 Nf6 d4 d6 Bb5"],
    ["w", 3, "e4 e5 Nf3 Nc6 c3 Nf6 d4 d6 d5"],
    ["w", 2, "e4 e5 Nf3 Nc6 c3 Nf6 d4 d6 d5 Ne7 Bb5+"],
    ["w", 8, "e4 e5 Nf3 Nc6 c3 Nf6 d4 exd4 e5"],
    ["w", 4, "e4 e5 Nf3 Nc6 c3 Nf6 d4 exd4 e5 Nd5 Bc4"],
    ["w", 7, "e4 e5 Nf3 Nc6 c3 Nf6 d4 exd4 e5 Nd5 Bc4 Nb6 Bb3"],
    ["w", 4, "e4 e5 Nf3 Nc6 c3 Nf6 d4 exd4 e5 Ne4 cxd4"],
    ["w", 3, "e4 e5 Nf3 Nc6 c3 Nf6 d4 exd4 e5 Ne4 cxd4 Bb4+ Bd2"],
    ["w", 4, "e4 e5 Nf3 Nc6 c3 Nf6 d4 exd4 e5 Ng4 Nxd4"],
    ["w", 7, "e4 e5 Nf3 Nc6 c3 Nf6 d4 exd4 e5 Ng4 cxd4"],
    ["w", 3, "e4 e5 Nf3 Nc6 c3 Nf6 d4 exd4 e5 Ng8 cxd4"],
    ["w", 2, "e4 e5 Nf3 Nc6 c3 Nf6 d4 exd4 e5 Ng8 cxd4 d6 d5"],
    ["w", 2, "e4 e5 Nf3 Nc6 c3 Nf6 d4 exd4 e5 Ng8 cxd4 f6 exf6"],
    ["w", 5, "e4 e5 Nf3 Nc6 c3 Nf6 d4 exd4 e5 Nxe5 Nxe5"],
    ["w", 2, "e4 e5 Nf3 Nc6 c3 Nf6 d4 exd4 e5 Nxe5 cxd4"],
    ["w", 4, "e4 e5 Nf3 Nc6 c3 Nf6 d4 exd4 e5 Qe7 cxd4"],
    ["w", 1, "e4 e5 Nf3 Nc6 c3 d5 d4 dxe4 Nxe5 Nxe5 dxe5"],
    ["w", 3, "e4 e5 Nf3 Nc6 c3 d5 d4 dxe4 Nxe5 Nxe5 dxe5 Qxd1+ Kxd1"],
    ["w", 1, "e4 e5 Nf3 Nc6 c3 d5 exd5"],
    ["w", 4, "e4 e5 Nf3 Nc6 c3 d5 exd5 Qxd5 d4"],
    ["w", 2, "e4 e5 Nf3 Nc6 c3 d6 Bb5"],
    ["w", 3, "e4 e5 Nf3 Nc6 c3 d6 d4"],
    ["w", 2, "e4 e5 Nf3 Nc6 c3 d6 d4 Bg4 Bb5"],
    ["w", 4, "e4 e5 Nf3 Nc6 c3 d6 d4 Bg4 d5"],
    ["w", 4, "e4 e5 Nf3 Nc6 c3 d6 d4 exd4 cxd4"],
    ["w", 2, "e4 e5 Nf3 Nc6 c3 d6 d4 exd4 cxd4 Bg4 Bb5"],
    ["w", 3, "e4 e5 Nf3 Nc6 c3 f5 d4"],
    ["w", 2, "e4 e5 Nf3 Nf6 Bd3"],
    ["w", 4, "e4 e5 Nf3 Nf6 Nc3"],
    ["w", 3, "e4 e5 Nf3 Nf6 Nc3 Bc5 Nxe5"],
    ["w", 4, "e4 e5 Nf3 Nf6 Nxe5"],
    ["w", 2, "e4 e5 Nf3 Nf6 c3"],
    ["w", 1, "e4 e5 Nf3 Nf6 c3 Bc5 d4"],
    ["w", 3, "e4 e5 Nf3 Nf6 c3 Bc5 d4 exd4 cxd4"],
    ["w", 5, "e4 e5 Nf3 Nf6 c3 Nc6 d4"],
    ["w", 4, "e4 e5 Nf3 Nf6 c3 Nxe4 Nxe5"],
    ["w", 3, "e4 e5 Nf3 Nf6 c3 c6 d4 d5 exd5"],
    ["w", 3, "e4 e5 Nf3 Qf6 Nc3"],
    ["w", 2, "e4 e5 Nf3 Qf6 c3"],
    ["w", 3, "e4 e5 Nf3 d5 exd5"],
    ["w", 3, "e4 e5 Nf3 d5 exd5 Qxd5 Nc3"],
    ["w", 2, "e4 e5 Nf3 d5 exd5 e4 Ne5"],
    ["w", 11, "e4 e5 Nf3 d6 Nc3"],
    ["w", 2, "e4 e5 Nf3 d6 Nc3 Nf6 Bb5+"],
    ["w", 7, "e4 e5 Nf3 d6 c3"],
    ["w", 3, "e4 e5 Nf3 d6 c3 Bg4 Be2"],
    ["w", 2, "e4 e5 Nf3 d6 c3 Nf6 d4"],
    ["w", 2, "e4 e5 Nf3 d6 c3 Nf6 d4 exd4 cxd4"],
    ["w", 3, "e4 e5 Nf3 d6 c3 Nf6 d4 exd4 e5"],
    ["w", 5, "e4 e5 Nf3 d6 d4"],
    ["w", 4, "e4 e5 Nf3 f6 Nc3"],
    ["w", 3, "e4 e5 Nf3 f6 d4"],
    ["w", 2, "e4 e5 Nf3 f6 d4 d6 d5"],
    ["w", 4, "e4 e5 d4"],
    ["w", 5, "e4 e6 Nf3"],
    ["w", 20, "e4 e6 d4"],
    ["w", 3, "e4 e6 d4 Nc6 d5 exd5 exd5"],
    ["w", 5, "e4 e6 d4 d5 e5"],
    ["w", 2, "e4 e6 d4 d5 exd5"],
    ["w", 3, "e4 e6 d4 d6 d5"],
    ["w", 3, "e4 e6 d4 d6 e5"],
    ["w", 2, "e4 f6 Nf3"],
    ["w", 3, "e4 g6 d4"],
    ["w", 4, "e4 g6 d4 Bg7 Ne2"],
    ["w", 3, "e4 g6 d4 Bg7 Nf3"],
    ["w", 2, "e4 g6 d4 Bg7 e5"],
    ["w", 4, "e4 g6 d4 Bg7 e5 e6 Nf3"]
  ];

  const OPENING_LABELS = [
    { name: "Sicilian Defence", moves: "e2e4 c7c5" },
    { name: "London System", moves: "d2d4 d7d5 c1f4" },
    { name: "London System", moves: "d2d4 g8f6 c1f4" },
    { name: "Queen’s Pawn Game", moves: "d2d4 d7d5" },
    { name: "Queen’s Pawn Opening", moves: "d4" },
    { name: "King’s Pawn Opening", moves: "e4" },
    { name: "King’s Pawn Game", moves: "e4 e5" },
    { name: "King’s Knight Opening", moves: "e4 e5 Nf3" },
    { name: "Ponziani Opening", moves: "e4 e5 Nf3 Nc6 c3" },
    { name: "Ponziani Opening: Jaenisch Counterattack", moves: "e4 e5 Nf3 Nc6 c3 Nf6" },
    { name: "Three Knights Game", moves: "e4 e5 Nf3 Nc6 Nc3" },
    { name: "Four Knights Game", moves: "e4 e5 Nf3 Nc6 Nc3 Nf6" },
    { name: "Petrov’s Defence", moves: "e4 e5 Nf3 Nf6" },
    { name: "Petrov’s Defence: Three Knights Game", moves: "e4 e5 Nf3 Nf6 Nc3" },
    { name: "Philidor Defence", moves: "e4 e5 Nf3 d6" },
    { name: "Alapin’s Opening", moves: "e4 e5 Ne2" },
    { name: "Scandinavian Defence", moves: "e4 d5" },
    { name: "Scandinavian Defence: Gubinsky-Melts", moves: "e4 d5 exd5 Qxd5 Nc3 Qd6" },
    { name: "Blackmar–Diemer Gambit", moves: "e4 d5 d4 dxe4 Nc3" },
    { name: "French Defence", moves: "e4 e6" },
    { name: "Caro-Kann Defence", moves: "e4 c6" },
    { name: "Pirc Defence", moves: "e4 d6" },
    { name: "Modern Defence", moves: "e4 g6" },
    { name: "Alekhine’s Defence", moves: "e4 Nf6" },
    { name: "Nimzowitsch Defence", moves: "e4 Nc6" },
    { name: "Queen’s Gambit", moves: "d4 d5 c4" },
    { name: "Queen’s Pawn Game: Chigorin Variation", moves: "d4 d5 Nf3 Nc6" },
    { name: "Réti Opening", moves: "Nf3" },
    { name: "Van ’t Kruijs Opening", moves: "e3" },
    { name: "King’s Fianchetto Opening", moves: "g3" },
    { name: "Nimzo-Larsen Attack", moves: "b3" },
    { name: "Van Geet Opening", moves: "Nc3" },
    { name: "Mieses Opening", moves: "d3" },
    { name: "English Opening", moves: "c4" }
  ];

  // Book moves are written either as squares (e2e4) or in normal notation (Nf3).
  const UCI_TOKEN = /^[a-h][1-8][a-h][1-8][qrbn]?$/;
  function bookMove(game, legal, token) {
    if (UCI_TOKEN.test(token)) return legal.find((m) => uciOf(m) === token);
    const plain = token.replace(/[+#!?]/g, "");
    return legal.find((m) => game.sanBase(m, legal) === plain);
  }

  const BOOK = { w: new Map(), b: new Map() };
  const OPENING_NAMES = new Map();
  let bookReady = false;

  function buildBook() {
    if (bookReady) return;
    bookReady = true;
    const name = (game, label) => {
      const key = game.key();
      if (!OPENING_NAMES.has(key)) OPENING_NAMES.set(key, label);
    };
    const addOption = (side, game, token, weight) => {
      const key = game.key();
      const options = BOOK[side].get(key) || new Map();
      options.set(token, (options.get(token) || 0) + weight);
      BOOK[side].set(key, options);
    };
    for (const label of OPENING_LABELS) {
      const game = new Game();
      for (const step of label.moves.split(" ")) game.make(bookMove(game, game.moves(), step));
      name(game, label.name);
    }
    for (const [side, weight, moves, from = 0] of GAME_LINES) {
      const game = new Game();
      const steps = moves.split(" ");
      for (let ply = 0; ply < steps.length; ply += 1) {
        const legal = game.moves();
        const move = bookMove(game, legal, steps[ply]);
        if (!move) {
          console.warn(`Chess book: ${steps[ply]} is not legal after ${steps.slice(0, ply).join(" ")}`);
          break;
        }
        if (game.turn === side && ply >= from) addOption(side, game, uciOf(move), weight);
        game.make(move);
      }
    }
    for (const line of BOOK_LINES) {
      const game = new Game();
      const steps = line.moves.split(" ");
      for (let ply = 0; ply < steps.length; ply += 1) {
        const move = bookMove(game, game.moves(), steps[ply]);
        if (!move) {
          console.warn(`Chess book: ${steps[ply]} is not legal in "${line.name}"`);
          break;
        }
        if (game.turn === line.as) addOption(line.as, game, uciOf(move), line.weight ?? 1);
        game.make(move);
        if (ply + 1 >= line.at) name(game, line.name);
      }
    }
  }

  function chooseBotMove(game, legal, botColor, style) {
    buildBook();
    const options = BOOK[botColor].get(game.key());
    if (options) {
      // Lines that share a position add up, so common choices come up more often.
      const bookMoves = [...options].map(([uci, weight]) => ({ move: legal.find((m) => uciOf(m) === uci), weight })).filter((entry) => entry.move);
      let roll = Math.random() * bookMoves.reduce((sum, entry) => sum + entry.weight, 0);
      for (const entry of bookMoves) {
        roll -= entry.weight;
        if (roll <= 0) return entry.move;
      }
      if (bookMoves.length) return bookMoves[bookMoves.length - 1].move;
    }
    return engineMove(game, legal, style);
  }

  function openingName(game) {
    if (!bookReady && game.history.length) buildBook();
    for (let i = game.positions.length - 1; i >= 0; i -= 1) {
      const name = OPENING_NAMES.get(game.positions[i]);
      if (name) return name;
    }
    return "";
  }

  /* ---------- The board on the page ---------- */

  const PIECE_SHAPES = {
    p: '<circle cx="20" cy="12.5" r="5"/><rect x="15.5" y="17.6" width="9" height="3" rx="1.2"/><path d="M14.5 30.8c0-5.6 2.2-9.6 5.5-9.6s5.5 4 5.5 9.6z"/><rect x="11" y="30.5" width="18" height="4.5" rx="1.6"/>',
    r: '<rect x="10" y="30.5" width="20" height="4.5" rx="1.4"/><path d="M13.5 30.5 14.5 17h11l1 13.5z"/><path d="M12 17V9.5h3.5v3h3v-3h3v3h3v-3H28V17z"/>',
    b: '<rect x="11" y="30.5" width="18" height="4.5" rx="1.6"/><path d="M14 30.5c.4-4 2.2-6.3 3.6-7.5h4.8c1.4 1.2 3.2 3.5 3.6 7.5z"/><path d="M20 7.6c4.6 3.4 6.4 8.2 3.6 15.4h-7.2c-2.8-7.2-1-12 3.6-15.4z"/><circle cx="20" cy="5.6" r="2"/><path class="piece-line" d="m22.2 12.4-4 4.8"/>',
    n: '<rect x="11" y="30.5" width="19" height="4.5" rx="1.6"/><path d="M13 30.5c.4-5.5 3.8-8.4 5.8-11.5l-4.9 2.3c-1.9.9-4-.1-4.4-2.1-.3-1.4.2-2.7 1.2-3.7l6.2-6.3.8-3.2 2.2 2.6c5.7.6 9.4 5.3 9.6 12.5.1 3.2-.4 6.3-.9 9.4z"/><circle class="piece-eye" cx="16.6" cy="12.2" r="1.2"/>',
    q: '<rect x="10.5" y="30.5" width="19" height="4.5" rx="1.6"/><path d="M12.5 30.5 9.8 14.5l5.4 7.6 1.4-11.1 3.4 9.6 3.4-9.6 1.4 11.1 5.4-7.6-2.7 16z"/><circle cx="9.6" cy="12.6" r="2"/><circle cx="16.6" cy="9.1" r="2"/><circle cx="23.4" cy="9.1" r="2"/><circle cx="30.4" cy="12.6" r="2"/>',
    k: '<rect x="10.5" y="30.5" width="19" height="4.5" rx="1.6"/><path d="M12.8 30.5c-2.6-6.1-1.4-12.2 7.2-12.2s9.8 6.1 7.2 12.2z"/><path d="M18.6 18.3V12h-3.2V9.2h3.2V5.8h2.8v3.4h3.2V12h-3.2v6.3z"/><path class="piece-line" d="M13.6 25.2h12.8"/>'
  };
  const PIECE_NAMES = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };
  const pieceSvg = (piece) => `<svg class="chess-piece piece-${colorOf(piece)}" viewBox="0 0 40 40" aria-hidden="true" focusable="false">${PIECE_SHAPES[typeOf(piece)]}</svg>`;

  function initChessScene() {
    const root = document.querySelector("[data-chess]");
    if (!root) return;
    const boardEl = root.querySelector("[data-chess-board]");
    const promoEl = root.querySelector("[data-chess-promo]");
    const statusEl = root.querySelector("[data-chess-status]");
    const openingEl = root.querySelector("[data-chess-opening]");
    const movesEl = root.querySelector("[data-chess-moves]");
    const undoButton = root.querySelector("[data-chess-undo]");
    const sideButtons = [...root.querySelectorAll("[data-chess-new]")];
    const timeButtons = [...root.querySelectorAll("[data-chess-time]")];
    const clockEls = { bot: root.querySelector('[data-chess-clock="bot"]'), you: root.querySelector('[data-chess-clock="you"]') };

    let game;
    let human = WHITE;
    let legal = [];
    let selected = -1;
    let busy = false;
    let finished = false;
    let sans = [];
    let focusIndex = 52; // e2 from White's side
    let botTimer = 0;

    // Clocks, in milliseconds. base is the starting time (0 = no clock).
    // A side's clock starts once both sides have made a move, and pauses while the tab is hidden.
    let base = Number(timeButtons.find((button) => button.classList.contains("is-current"))?.dataset.chessTime || 0) * 1000;
    let left = { w: base, b: base };
    let since = 0;
    let ticker = 0;
    let botStarted = 0;
    let premove = null; // a move bot-me has lined up during your turn, like a chess.com premove
    let premoveTimer = 0;

    const timeLeft = (color) => left[color] - (since && game.turn === color ? performance.now() - since : 0);
    const formatClock = (ms) => {
      if (ms < 10000) return `0:${(Math.floor(ms / 100) / 10).toFixed(1).padStart(4, "0")}`;
      const seconds = Math.floor(ms / 1000);
      return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
    };

    function renderClocks() {
      const sides = { bot: human === WHITE ? BLACK : WHITE, you: human };
      Object.entries(clockEls).forEach(([who, el]) => {
        if (!el) return;
        el.hidden = !base;
        if (!base) return;
        const ms = Math.max(0, timeLeft(sides[who]));
        el.textContent = formatClock(ms);
        el.classList.toggle("is-turn", !finished && game.turn === sides[who]);
        el.classList.toggle("is-low", ms < (base <= 60000 ? 10000 : 20000));
        el.classList.toggle("is-out", ms <= 0);
      });
    }

    function startClock() {
      since = base && !finished && game.history.length >= 2 && !document.hidden ? performance.now() : 0;
      if (since && !ticker) ticker = window.setInterval(tick, 100);
      renderClocks();
    }

    function stopClock() {
      if (since) left[game.turn] = Math.max(0, left[game.turn] - (performance.now() - since));
      since = 0;
      if (ticker) window.clearInterval(ticker);
      ticker = 0;
    }

    function tick() {
      if (since && timeLeft(game.turn) <= 0) flag(game.turn);
      else renderClocks();
    }

    function flag(color) {
      stopClock();
      clearPremove();
      left[color] = 0;
      if (botTimer) window.clearTimeout(botTimer);
      botTimer = 0;
      closePromotion();
      finished = true;
      busy = false;
      selected = -1;
      const draw = !canMate(game, color === WHITE ? BLACK : WHITE);
      render();
      if (color === human) {
        statusEl.textContent = draw ? "Out of time, but bot-me can’t checkmate with what’s left. Draw." : "Out of time. Bot-me wins on the clock.";
      } else {
        statusEl.textContent = draw ? "Bot-me ran out of time, but you can’t checkmate with what’s left. Draw." : "Bot-me ran out of time. You win on the clock! (Honestly, very on brand.)";
      }
    }

    const squares = [];
    for (let i = 0; i < 64; i += 1) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "chess-sq";
      button.tabIndex = -1;
      boardEl.append(button);
      squares.push(button);
    }

    const squareAt = (index) => {
      let row = Math.floor(index / 8);
      let col = index % 8;
      if (human === BLACK) { row = 7 - row; col = 7 - col; }
      return row * 16 + col;
    };

    function render() {
      const last = game.history[game.history.length - 1]?.move;
      const checkSquare = game.inCheck() ? game.kings[game.turn] : -1;
      const targets = selected === -1 ? [] : legal.filter((m) => m.from === selected);
      squares.forEach((button, index) => {
        const sq = squareAt(index);
        const piece = game.board[sq];
        const row = sq >> 4;
        const col = sq & 7;
        const target = targets.find((m) => m.to === sq);
        button.dataset.sq = String(sq);
        button.className = "chess-sq";
        if ((row + col) % 2 === 1) button.classList.add("is-dark");
        if (last && (last.from === sq || last.to === sq)) button.classList.add("is-last");
        if (sq === selected) button.classList.add("is-selected");
        if (sq === checkSquare) button.classList.add("is-check");
        if (target) button.classList.add(target.captured ? "is-capture" : "is-target");
        let html = piece ? pieceSvg(piece) : "";
        if (index % 8 === 0) html += `<span class="chess-coord chess-coord-rank" aria-hidden="true">${8 - row}</span>`;
        if (index >= 56) html += `<span class="chess-coord chess-coord-file" aria-hidden="true">${"abcdefgh"[col]}</span>`;
        button.innerHTML = html;
        const label = piece ? `${colorOf(piece) === WHITE ? "white" : "black"} ${PIECE_NAMES[typeOf(piece)]}` : "empty";
        button.setAttribute("aria-label", `${squareName(sq)}, ${label}${target ? ", legal move" : ""}`);
        button.tabIndex = index === focusIndex ? 0 : -1;
      });

      const parts = [];
      sans.forEach((san, i) => {
        const startsWithBlack = game.history.length && colorOf(game.history[0].move.piece) === BLACK;
        const ply = i + (startsWithBlack ? 1 : 0);
        if (ply % 2 === 0) parts.push(`${ply / 2 + 1}. ${san}`);
        else parts.push(i === 0 ? `1… ${san}` : san);
      });
      movesEl.textContent = parts.join(" ");
      movesEl.scrollTop = movesEl.scrollHeight;
      const name = openingName(game);
      openingEl.hidden = !name;
      openingEl.textContent = name ? `Opening: ${name}` : "";
      undoButton.disabled = busy || !game.history.some((entry) => colorOf(entry.move.piece) === human);
      sideButtons.forEach((button) => button.classList.toggle("is-current", button.dataset.chessNew === human));
      renderClocks();
    }

    function finish(result) {
      finished = true;
      const messages = {
        stalemate: "Stalemate. Nobody wins, everybody’s tired.",
        fifty: "Draw by the fifty-move rule.",
        repetition: "Draw by repetition. We’re going in circles.",
        material: "Draw. There aren’t enough pieces left to checkmate."
      };
      if (result.reason === "checkmate") {
        statusEl.textContent = result.winner === human
          ? "Checkmate! You beat bot-me. Don’t tell the real one."
          : "Checkmate. Bot-me wins this one. Rematch?";
      } else {
        statusEl.textContent = messages[result.reason];
      }
    }

    function afterMove() {
      const result = game.outcome();
      legal = result.legal;
      selected = -1;
      if (result.over) {
        busy = false;
        render();
        finish(result);
        return;
      }
      startClock();
      if (game.turn === human) {
        busy = false;
        statusEl.textContent = game.inCheck() ? "Check! Your move." : "Your move.";
        render();
        if (base) premoveTimer = window.setTimeout(planPremove, 0);
      } else {
        busy = true;
        statusEl.textContent = "Bot-me is thinking…";
        render();
        botStarted = performance.now();
        // A premove that's still legal goes straight through, good idea or not. That's how premoves work.
        const queued = premove && legal.find((m) => m.from === premove.from && m.to === premove.to && (m.promotion || "") === premove.promotion);
        clearPremove();
        if (queued) {
          const color = game.turn;
          botTimer = window.setTimeout(() => {
            botTimer = 0;
            if (!finished && game.turn === color) makeMove(queued);
          }, 100);
        } else {
          botTimer = window.setTimeout(botTurn, 30);
        }
      }
    }

    function clearPremove() {
      if (premoveTimer) window.clearTimeout(premoveTimer);
      premoveTimer = 0;
      premove = null;
    }

    // How careful bot-me is: sloppier in bullet, sloppier still when its clock is low.
    function botStyle(color) {
      const habit = CLOCK_HABITS[base / 1000];
      if (!habit) return {};
      const clockOn = game.history.length >= 2;
      return {
        careless: habit.careless + (clockOn && left[color] < base * 0.25 ? 0.1 : 0),
        quick: clockOn && left[color] < 10000
      };
    }

    // While you think, bot-me sometimes guesses your reply and lines up its answer.
    // If it could lose the piece it just moved, it expects you to take and lines up the recapture.
    function planPremove() {
      premoveTimer = 0;
      premove = null;
      const habit = CLOCK_HABITS[base / 1000];
      if (!habit || finished || game.turn !== human || game.history.length < 2) return;
      const bot = human === WHITE ? BLACK : WHITE;
      const lastTo = game.history[game.history.length - 1].move.to;
      const cheapest = (moves) => moves.sort((a, b) => VALUE[typeOf(a.piece)] - VALUE[typeOf(b.piece)])[0];
      const yourTake = cheapest(legal.filter((m) => m.to === lastTo));
      const band = timeBand(base, left[bot]);
      if (Math.random() >= (yourTake ? habit.premove.recapture[band] : habit.premove.other[band])) return;
      const guess = yourTake || engineMove(game, legal, { quick: true, careless: 0 });
      game.make(guess);
      const replies = game.moves();
      let reply = null;
      if (replies.length) reply = (yourTake && cheapest(replies.filter((m) => m.to === lastTo))) || chooseBotMove(game, replies, bot, botStyle(bot));
      game.undo();
      if (reply) premove = { from: reply.from, to: reply.to, promotion: reply.promotion || "" };
    }

    function makeMove(move) {
      if (since && timeLeft(game.turn) <= 0) { flag(game.turn); return; }
      stopClock();
      sans.push(game.san(move, legal));
      game.play(move);
      afterMove();
    }

    // Bot-me picks its move straight away, then waits until it has used about as much time as David would.
    function botTurn() {
      botTimer = 0;
      if (finished || game.turn === human) return;
      const color = game.turn;
      const habit = CLOCK_HABITS[base / 1000];
      const clockOn = Boolean(habit) && game.history.length >= 2;
      const move = chooseBotMove(game, legal, color, botStyle(color));
      let plan = 450 + Math.random() * 450;
      if (clockOn) plan = thinkTime(base, left[color], Math.floor(game.history.length / 2) + 1);
      else if (habit) plan = (base <= 60000 ? 300 : 600) + Math.random() * 500;
      botTimer = window.setTimeout(() => {
        botTimer = 0;
        if (!finished && game.turn === color) makeMove(move);
      }, Math.max(0, plan - (performance.now() - botStarted)));
    }

    function closePromotion() {
      if (promoEl.hidden) return;
      promoEl.hidden = true;
      promoEl.replaceChildren();
      if (!busy && !finished && game.turn === human) statusEl.textContent = game.inCheck() ? "Check! Your move." : "Your move.";
    }

    function askPromotion(options) {
      promoEl.innerHTML = `<div class="chess-promo-options" role="group" aria-label="Choose a piece to promote to">${["q", "r", "b", "n"].map((type) => {
        const piece = human === WHITE ? type.toUpperCase() : type;
        return `<button type="button" data-promo="${type}" aria-label="Promote to ${PIECE_NAMES[type]}">${pieceSvg(piece)}</button>`;
      }).join("")}</div>`;
      promoEl.hidden = false;
      statusEl.textContent = "Pick a piece for your pawn.";
      promoEl.querySelector("button")?.focus();
      promoEl.onclick = (event) => {
        const choice = event.target.closest("[data-promo]");
        if (choice) {
          closePromotion();
          makeMove(options.find((m) => m.promotion === choice.dataset.promo));
        } else if (event.target === promoEl) {
          closePromotion();
          selected = -1;
          render();
        }
      };
    }

    function choose(sq) {
      if (busy || finished || game.turn !== human || !promoEl.hidden) return;
      if (selected !== -1) {
        const options = legal.filter((m) => m.from === selected && m.to === sq);
        if (options.length > 1) { askPromotion(options); return; }
        if (options.length === 1) { makeMove(options[0]); return; }
      }
      const piece = game.board[sq];
      selected = piece && colorOf(piece) === human && sq !== selected ? sq : -1;
      render();
    }

    boardEl.addEventListener("click", (event) => {
      const button = event.target.closest("[data-sq]");
      if (!button) return;
      focusIndex = squares.indexOf(button);
      choose(Number(button.dataset.sq));
    });

    // Arrow keys move around the board; Enter or Space picks a square.
    boardEl.addEventListener("keydown", (event) => {
      const moves = { ArrowUp: -8, ArrowDown: 8, ArrowLeft: -1, ArrowRight: 1 };
      if (!(event.key in moves)) return;
      event.preventDefault();
      const next = focusIndex + moves[event.key];
      if (next < 0 || next > 63) return;
      if ((event.key === "ArrowLeft" || event.key === "ArrowRight") && Math.floor(next / 8) !== Math.floor(focusIndex / 8)) return;
      squares[focusIndex].tabIndex = -1;
      focusIndex = next;
      squares[focusIndex].tabIndex = 0;
      squares[focusIndex].focus();
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && !promoEl.hidden) {
        closePromotion();
        selected = -1;
        render();
      }
    });

    function newGame(side) {
      if (botTimer) window.clearTimeout(botTimer);
      botTimer = 0;
      clearPremove();
      if (game) stopClock();
      closePromotion();
      game = new Game();
      human = side;
      sans = [];
      finished = false;
      selected = -1;
      focusIndex = 52;
      left = { w: base, b: base };
      legal = game.moves();
      undoButton.hidden = Boolean(base);
      timeButtons.forEach((button) => {
        const on = Number(button.dataset.chessTime) * 1000 === base;
        button.classList.toggle("is-current", on);
        button.setAttribute("aria-pressed", String(on));
      });
      const bullet = base && base <= 60000;
      if (human === WHITE) {
        busy = false;
        statusEl.textContent = bullet ? "Bullet, my specialty. Can you out-think me and think faster? Let’s find out." : `You’re White${base ? `, ${base / 60000}+0` : ""}. Your move.`;
        render();
      } else {
        afterMove();
        statusEl.textContent = bullet ? "Bullet, my specialty. Let’s find out. Bot-me moves first…" : `You’re Black${base ? `, ${base / 60000}+0` : ""}. Bot-me moves first…`;
      }
    }

    sideButtons.forEach((button) => button.addEventListener("click", () => newGame(button.dataset.chessNew)));
    timeButtons.forEach((button) => button.addEventListener("click", () => {
      base = Number(button.dataset.chessTime) * 1000;
      newGame(human);
    }));

    // The clock pauses while the tab is in the background, for both of you.
    document.addEventListener("visibilitychange", () => {
      if (!base || finished || !game) return;
      if (document.hidden) stopClock();
      else startClock();
    });

    undoButton.addEventListener("click", () => {
      if (busy || !promoEl.hidden || base) return;
      // Take back bot-me's reply and your last move.
      let undone = 0;
      while (game.history.length) {
        const move = game.takeBack();
        sans.pop();
        undone += 1;
        if (colorOf(move.piece) === human) break;
      }
      if (!undone) return;
      finished = false;
      afterMove();
    });

    newGame(WHITE);
    // Build the opening book when the page is idle instead of while it loads.
    if ("requestIdleCallback" in window) window.requestIdleCallback(buildBook, { timeout: 2000 });
    else window.setTimeout(buildBook, 300);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", initChessScene, { once: true });
  else initChessScene();
})();
