// Two-phase Rubik's Cube solver (Kociemba's algorithm, reimplemented from scratch).
// Solves each cube in /input and its inverse with a node-count budget, keeps the shorter solution.
// Node 22, standard library only. Deterministic: node budgets only, never the clock.

import * as fs from "node:fs";
import * as path from "node:path";

const FACES = "URFDLB";
const PHASE2_MOVES = new Uint8Array([0, 1, 2, 4, 7, 9, 10, 11, 13, 16]);
const IS_PHASE2_MOVE = new Uint8Array(18);
const MOVE_PARITY = new Uint8Array(18);

for (const move of PHASE2_MOVES) IS_PHASE2_MOVE[move] = 1;
for (let move = 0; move < 18; move++) {
  MOVE_PARITY[move] = move % 3 === 1 ? 0 : 1;
}

const BASIC_CP: readonly (readonly number[])[] = [
  [3, 0, 1, 2, 4, 5, 6, 7],
  [4, 1, 2, 0, 7, 5, 6, 3],
  [1, 5, 2, 3, 0, 4, 6, 7],
  [0, 1, 2, 3, 5, 6, 7, 4],
  [0, 2, 6, 3, 4, 1, 5, 7],
  [0, 1, 3, 7, 4, 5, 2, 6],
];

const BASIC_CO: readonly (readonly number[])[] = [
  [0, 0, 0, 0, 0, 0, 0, 0],
  [2, 0, 0, 1, 1, 0, 0, 2],
  [1, 2, 0, 0, 2, 1, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0],
  [0, 1, 2, 0, 0, 2, 1, 0],
  [0, 0, 1, 2, 0, 0, 2, 1],
];

const BASIC_EP: readonly (readonly number[])[] = [
  [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11],
  [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0],
  [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11],
  [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11],
  [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11],
  [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7],
];

const BASIC_EO: readonly (readonly number[])[] = [
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1],
];

class Cube {
  cp = new Uint8Array(8);
  co = new Uint8Array(8);
  ep = new Uint8Array(12);
  eo = new Uint8Array(12);

  private workCp = new Uint8Array(8);
  private workCo = new Uint8Array(8);
  private workEp = new Uint8Array(12);
  private workEo = new Uint8Array(12);

  constructor() {
    this.reset();
  }

  reset(): void {
    for (let i = 0; i < 8; i++) {
      this.cp[i] = i;
      this.co[i] = 0;
    }
    for (let i = 0; i < 12; i++) {
      this.ep[i] = i;
      this.eo[i] = 0;
    }
  }

  turn(face: number): void {
    const permutationC = BASIC_CP[face];
    const orientationC = BASIC_CO[face];
    const permutationE = BASIC_EP[face];
    const orientationE = BASIC_EO[face];

    for (let i = 0; i < 8; i++) {
      const source = permutationC[i];
      this.workCp[i] = this.cp[source];
      this.workCo[i] = (this.co[source] + orientationC[i]) % 3;
    }

    for (let i = 0; i < 12; i++) {
      const source = permutationE[i];
      this.workEp[i] = this.ep[source];
      this.workEo[i] = this.eo[source] ^ orientationE[i];
    }

    let temporary = this.cp;
    this.cp = this.workCp;
    this.workCp = temporary;

    temporary = this.co;
    this.co = this.workCo;
    this.workCo = temporary;

    temporary = this.ep;
    this.ep = this.workEp;
    this.workEp = temporary;

    temporary = this.eo;
    this.eo = this.workEo;
    this.workEo = temporary;
  }

  move(move: number): void {
    const face = Math.floor(move / 3);
    const repetitions = move % 3 + 1;
    for (let i = 0; i < repetitions; i++) this.turn(face);
  }
}

const CORNER_FACELETS: readonly (readonly number[])[] = [
  [8, 9, 20],
  [6, 18, 38],
  [0, 36, 47],
  [2, 45, 11],
  [29, 26, 15],
  [27, 44, 24],
  [33, 53, 42],
  [35, 17, 51],
];

const EDGE_FACELETS: readonly (readonly number[])[] = [
  [5, 10],
  [7, 19],
  [3, 37],
  [1, 46],
  [32, 16],
  [28, 25],
  [30, 43],
  [34, 52],
  [23, 12],
  [21, 41],
  [50, 39],
  [48, 14],
];

const CORNER_COLORS = [
  "URF", "UFL", "ULB", "UBR", "DFR", "DLF", "DBL", "DRB",
];

const EDGE_COLORS = [
  "UR", "UF", "UL", "UB", "DR", "DF", "DL", "DB", "FR", "FL", "BL", "BR",
];

function permutationParity(permutation: Uint8Array): number {
  let parity = 0;
  for (let i = 0; i < permutation.length; i++) {
    for (let j = i + 1; j < permutation.length; j++) {
      if (permutation[i] > permutation[j]) parity ^= 1;
    }
  }
  return parity;
}

function fromFacelets(s: string): Cube | null {
  if (s.length !== 54) return null;

  const counts = new Uint8Array(6);
  for (let i = 0; i < 54; i++) {
    const color = FACES.indexOf(s[i]);
    if (color < 0) return null;
    counts[color]++;
  }

  for (let face = 0; face < 6; face++) {
    if (counts[face] !== 9 || s[face * 9 + 4] !== FACES[face]) {
      return null;
    }
  }

  const cube = new Cube();
  let seenCorners = 0;
  let seenEdges = 0;
  let cornerOrientationSum = 0;
  let edgeOrientationSum = 0;

  for (let position = 0; position < 8; position++) {
    const facelets = CORNER_FACELETS[position];
    let orientation = 0;

    while (orientation < 3) {
      const color = s[facelets[orientation]];
      if (color === "U" || color === "D") break;
      orientation++;
    }
    if (orientation === 3) return null;

    const color0 = s[facelets[orientation]];
    const color1 = s[facelets[(orientation + 1) % 3]];
    const color2 = s[facelets[(orientation + 2) % 3]];
    let piece = -1;

    for (let candidate = 0; candidate < 8; candidate++) {
      const colors = CORNER_COLORS[candidate];
      if (
        colors[0] === color0 &&
        colors[1] === color1 &&
        colors[2] === color2
      ) {
        piece = candidate;
        break;
      }
    }

    if (piece < 0 || (seenCorners & (1 << piece)) !== 0) return null;
    seenCorners |= 1 << piece;
    cube.cp[position] = piece;
    cube.co[position] = orientation;
    cornerOrientationSum += orientation;
  }

  for (let position = 0; position < 12; position++) {
    const facelets = EDGE_FACELETS[position];
    const color0 = s[facelets[0]];
    const color1 = s[facelets[1]];
    let piece = -1;
    let orientation = 0;

    for (let candidate = 0; candidate < 12; candidate++) {
      const colors = EDGE_COLORS[candidate];
      if (color0 === colors[0] && color1 === colors[1]) {
        piece = candidate;
        break;
      }
      if (color0 === colors[1] && color1 === colors[0]) {
        piece = candidate;
        orientation = 1;
        break;
      }
    }

    if (piece < 0 || (seenEdges & (1 << piece)) !== 0) return null;
    seenEdges |= 1 << piece;
    cube.ep[position] = piece;
    cube.eo[position] = orientation;
    edgeOrientationSum += orientation;
  }

  if (cornerOrientationSum % 3 !== 0 || edgeOrientationSum % 2 !== 0) {
    return null;
  }
  if (permutationParity(cube.cp) !== permutationParity(cube.ep)) {
    return null;
  }

  return cube;
}

function invert(cube: Cube): Cube {
  const inverse = new Cube();

  for (let i = 0; i < 8; i++) {
    const piece = cube.cp[i];
    inverse.cp[piece] = i;
    inverse.co[piece] = (3 - cube.co[i]) % 3;
  }

  for (let i = 0; i < 12; i++) {
    const piece = cube.ep[i];
    inverse.ep[piece] = i;
    inverse.eo[piece] = cube.eo[i];
  }

  return inverse;
}

/*
 * Whole-cube RELABELINGS: each maps the cube so a different pair of faces
 * becomes the U/D (phase-1) axis of the two-phase solver, diversifying the
 * search: a cube that is hard on one axis is often easy on another.
 *
 * This used to be a PHYSICAL rotation of the cubies, which is unsound
 * here and is why the multi-axis portfolio previously showed zero gain:
 * a physical rotation moves the centres, so the rotated state leaves the
 * cube group (its corner/edge parities disagree: par(cpPerm) = 0 but
 * par(epPerm) = 1), and the two-phase solver — which assumes its input
 * is in the group — then returns "solutions" that do not solve anything.
 * Every rotated-axis candidate was rejected by verification.
 *
 * A relabeling instead renames faces AND colours together, so it is an
 * automorphism of the cube group: it maps valid cubes to valid cubes,
 * fixes the solved cube, and the standard solver run on the relabeled
 * cube effectively solves the original with a different phase-1 axis.
 * For a rotation R with facelet permutation perm (slot s moves to
 * perm[s]) and face map fm (face f's stickers move to face fm[f]), the
 * relabeled facelet string is new[perm[s]] = fm[old[s]] (rotate the
 * facelets, then rename the colours). A move on face g of the relabeled
 * cube is a move on face fmInv[g] = inv(fm)[g] of the original cube.
 * Verified on all ten practice cubes: relabeling parses as a valid cube,
 * fixes the solved cube, and the conjugation identity
 * Phi(apply(conj(S), C)) = apply(S, Phi(C)) holds for inv(fm) (and
 * fails for fm). (The old axis-2 fmInv [5,1,0,4,2,3] was also a
 * transcription error; the correct inv(fm) is [2,1,3,5,4,0].)
 */
interface Rotation {
  perm: readonly number[];
  fm: readonly number[];
  fmInv: readonly number[];
}

const ROTATIONS: readonly Rotation[] = [
  {
    perm: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49, 50, 51, 52, 53],
    fm: [0, 1, 2, 3, 4, 5],
    fmInv: [0, 1, 2, 3, 4, 5],
  },
  {
    // +90 degrees about the F axis: R becomes U (R/L axis).
    perm: [42, 39, 36, 43, 40, 37, 44, 41, 38, 6, 3, 0, 7, 4, 1, 8, 5, 2, 24, 21, 18, 25, 22, 19, 26, 23, 20, 15, 12, 9, 16, 13, 10, 17, 14, 11, 33, 30, 27, 34, 31, 28, 35, 32, 29, 47, 50, 53, 46, 49, 52, 45, 48, 51],
    fm: [4, 0, 2, 1, 3, 5],
    fmInv: [1, 3, 2, 4, 0, 5],
  },
  {
    // +90 degrees about the R axis: F becomes U (F/B axis).
    perm: [53, 52, 51, 50, 49, 48, 47, 46, 45, 11, 14, 17, 10, 13, 16, 9, 12, 15, 0, 1, 2, 3, 4, 5, 6, 7, 8, 18, 19, 20, 21, 22, 23, 24, 25, 26, 42, 39, 36, 43, 40, 37, 44, 41, 38, 35, 34, 33, 32, 31, 30, 29, 28, 27],
    fm: [5, 1, 0, 2, 4, 3],
    fmInv: [2, 1, 3, 5, 4, 0],
  },
];

function relabelFacelets(facelets: string, rot: Rotation): string {
  const out = new Array<string>(54);
  for (let s = 0; s < 54; s++) {
    out[rot.perm[s]] = FACES[rot.fm[FACES.indexOf(facelets[s])]];
  }
  return out.join("");
}

function conjugateSolution(
  solution: readonly number[],
  fmInv: readonly number[],
): number[] {
  const result = new Array<number>(solution.length);
  for (let i = 0; i < solution.length; i++) {
    const move = solution[i];
    result[i] = fmInv[Math.floor(move / 3)] * 3 + (move % 3);
  }
  return result;
}

const BINOMIAL = new Int32Array(13 * 13);
for (let n = 0; n <= 12; n++) {
  BINOMIAL[n * 13] = 1;
  BINOMIAL[n * 13 + n] = 1;
  for (let k = 1; k < n; k++) {
    BINOMIAL[n * 13 + k] =
      BINOMIAL[(n - 1) * 13 + k - 1] +
      BINOMIAL[(n - 1) * 13 + k];
  }
}

const FACTORIAL = new Int32Array([1, 1, 2, 6, 24, 120, 720]);
const PERMUTATION_WORK = new Uint8Array(6);

function rotateLeft(a: Uint8Array, end: number): void {
  const first = a[0];
  for (let i = 0; i < end; i++) a[i] = a[i + 1];
  a[end] = first;
}

function rotateRight(a: Uint8Array, end: number): void {
  const last = a[end];
  for (let i = end; i > 0; i--) a[i] = a[i - 1];
  a[0] = last;
}

/*
 * Rank selected pieces by their position combination, followed by the
 * factorial-code rank obtained through rotations. Slice combinations scan
 * from the end; their permutation is still ordered by physical position.
 */
function getPartial(
  pieces: Uint8Array,
  first: number,
  count: number,
  reverse: boolean,
): number {
  let combination = 0;
  let found = 0;
  const end = first + count;
  const length = pieces.length;

  for (let j = 0; j < length; j++) {
    const position = reverse ? length - 1 - j : j;
    const piece = pieces[position];
    if (piece >= first && piece < end) {
      combination += BINOMIAL[j * 13 + found + 1];
      PERMUTATION_WORK[reverse ? count - 1 - found : found] = piece;
      found++;
    }
  }

  let permutation = 0;
  for (let j = count - 1; j > 0; j--) {
    let rotations = 0;
    while (PERMUTATION_WORK[j] !== first + j) {
      rotateLeft(PERMUTATION_WORK, j);
      rotations++;
    }
    permutation = permutation * (j + 1) + rotations;
  }

  return combination * FACTORIAL[count] + permutation;
}

function setPartial(
  pieces: Uint8Array,
  first: number,
  count: number,
  reverse: boolean,
  coordinate: number,
): void {
  const factorial = FACTORIAL[count];
  let combination = Math.floor(coordinate / factorial);
  let permutation = coordinate % factorial;

  for (let i = 0; i < count; i++) PERMUTATION_WORK[i] = first + i;

  for (let j = 1; j < count; j++) {
    const rotations = permutation % (j + 1);
    permutation = Math.floor(permutation / (j + 1));
    for (let i = 0; i < rotations; i++) {
      rotateRight(PERMUTATION_WORK, j);
    }
  }

  pieces.fill(255);
  let selected = count - 1;
  const length = pieces.length;

  for (let j = length - 1; j >= 0 && selected >= 0; j--) {
    const threshold = BINOMIAL[j * 13 + selected + 1];
    if (combination >= threshold) {
      const position = reverse ? length - 1 - j : j;
      const source = reverse ? count - 1 - selected : selected;
      pieces[position] = PERMUTATION_WORK[source];
      combination -= threshold;
      selected--;
    }
  }

  let remainingPiece = 0;
  for (let position = 0; position < length; position++) {
    if (pieces[position] !== 255) continue;
    while (remainingPiece >= first && remainingPiece < first + count) {
      remainingPiece++;
    }
    pieces[position] = remainingPiece++;
  }
}

function getTwist(cube: Cube): number {
  let coordinate = 0;
  for (let i = 0; i < 7; i++) coordinate = coordinate * 3 + cube.co[i];
  return coordinate;
}

function setTwist(cube: Cube, coordinate: number): void {
  let sum = 0;
  for (let i = 6; i >= 0; i--) {
    const orientation = coordinate % 3;
    cube.co[i] = orientation;
    sum += orientation;
    coordinate = Math.floor(coordinate / 3);
  }
  cube.co[7] = (3 - sum % 3) % 3;
}

function getFlip(cube: Cube): number {
  let coordinate = 0;
  for (let i = 0; i < 11; i++) coordinate = coordinate * 2 + cube.eo[i];
  return coordinate;
}

function setFlip(cube: Cube, coordinate: number): void {
  let parity = 0;
  for (let i = 10; i >= 0; i--) {
    const orientation = coordinate & 1;
    cube.eo[i] = orientation;
    parity ^= orientation;
    coordinate >>>= 1;
  }
  cube.eo[11] = parity;
}

function getFRtoBR(cube: Cube): number {
  return getPartial(cube.ep, 8, 4, true);
}

function getURFtoDLF(cube: Cube): number {
  return getPartial(cube.cp, 0, 6, false);
}

function getURtoDF(cube: Cube): number {
  return getPartial(cube.ep, 0, 6, false);
}

function getURtoUL(cube: Cube): number {
  return getPartial(cube.ep, 0, 3, false);
}

function getUBtoDF(cube: Cube): number {
  return getPartial(cube.ep, 3, 3, false);
}

type CoordinateGetter = (cube: Cube) => number;
type CoordinateSetter = (cube: Cube, coordinate: number) => void;

interface Tables {
  twist: Int32Array;
  flip: Int32Array;
  frToBr: Int32Array;
  urfToDlf: Int32Array;
  urToDf: Int32Array;
  urToUl: Int32Array;
  ubToDf: Int32Array;
  merge: Int32Array;
  sliceTwist: Uint8Array;
  sliceFlip: Uint8Array;
  twistFlip: Uint8Array;
  sliceUrfToDlfParity: Uint8Array;
  sliceUrToDfParity: Uint8Array;
  sliceMove: Int32Array;
}

let cachedTables: Tables | null = null;

function buildMoveTable(
  size: number,
  getCoordinate: CoordinateGetter,
  setCoordinate: CoordinateSetter,
): Int32Array {
  const table = new Int32Array(size * 18);
  const cube = new Cube();

  for (let coordinate = 0; coordinate < size; coordinate++) {
    cube.reset();
    setCoordinate(cube, coordinate);
    const offset = coordinate * 18;

    for (let face = 0; face < 6; face++) {
      for (let power = 0; power < 3; power++) {
        cube.turn(face);
        table[offset + face * 3 + power] = getCoordinate(cube);
      }
      cube.turn(face);
    }
  }

  return table;
}

function buildMergeTable(): Int32Array {
  const firstParts = new Uint8Array(336 * 8);
  const secondParts = new Uint8Array(336 * 8);
  firstParts.fill(255);
  secondParts.fill(255);

  const cube = new Cube();

  for (let coordinate = 0; coordinate < 336; coordinate++) {
    setPartial(cube.ep, 0, 3, false, coordinate);
    for (let position = 0; position < 8; position++) {
      const piece = cube.ep[position];
      if (piece < 3) firstParts[coordinate * 8 + position] = piece;
    }

    setPartial(cube.ep, 3, 3, false, coordinate);
    for (let position = 0; position < 8; position++) {
      const piece = cube.ep[position];
      if (piece >= 3 && piece < 6) {
        secondParts[coordinate * 8 + position] = piece;
      }
    }
  }

  const table = new Int32Array(336 * 336);
  table.fill(-1);

  for (let first = 0; first < 336; first++) {
    const firstOffset = first * 8;

    for (let second = 0; second < 336; second++) {
      const secondOffset = second * 8;
      cube.ep.fill(255);
      let conflict = false;

      for (let position = 0; position < 8; position++) {
        const a = firstParts[firstOffset + position];
        const b = secondParts[secondOffset + position];

        if (a !== 255 && b !== 255) {
          conflict = true;
          break;
        }

        cube.ep[position] = a !== 255 ? a : b;
      }

      if (conflict) continue;

      let piece = 6;
      for (let position = 0; position < 12; position++) {
        if (cube.ep[position] === 255) cube.ep[position] = piece++;
      }

      table[first * 336 + second] = getURtoDF(cube);
    }
  }

  return table;
}

function buildPhase1Pruning(
  orientationCount: number,
  orientationMoves: Int32Array,
  sliceMoves: Int32Array,
  queue: Int32Array,
): Uint8Array {
  const distances = new Uint8Array(orientationCount * 495);
  distances.fill(255);
  distances[0] = 0;

  let head = 0;
  let tail = 1;
  queue[0] = 0;

  while (head < tail) {
    const index = queue[head++];
    const orientation = Math.floor(index / 495);
    const slice = index - orientation * 495;
    const orientationOffset = orientation * 18;
    const sliceOffset = slice * 24 * 18;
    const distance = distances[index] + 1;

    for (let move = 0; move < 18; move++) {
      const nextOrientation = orientationMoves[orientationOffset + move];
      const nextSlice = Math.floor(sliceMoves[sliceOffset + move] / 24);
      const next = nextOrientation * 495 + nextSlice;

      if (distances[next] === 255) {
        distances[next] = distance;
        queue[tail++] = next;
      }
    }
  }

  return distances;
}

/*
 * Combined twist+flip pruning table for phase 1: the minimum number of
 * phase-1 moves that solves both the corner twist and the edge flip,
 * ignoring the slice. Indexed by twist * 2048 + flip (4,480,256 entries).
 * This bound is stronger than max(twist+slice, flip+slice) whenever the
 * twist and flip interact (both far from solved while the slice is close),
 * which is common mid-search. Built once by BFS.
 */
function buildTwistFlipPruning(
  twistMoves: Int32Array,
  flipMoves: Int32Array,
): Uint8Array {
  const size = 2187 * 2048;
  const distances = new Uint8Array(size);
  distances.fill(255);
  distances[0] = 0;

  const queue = new Int32Array(size);
  let head = 0;
  let tail = 1;
  queue[0] = 0;

  while (head < tail) {
    const index = queue[head++];
    const twist = Math.floor(index / 2048);
    const flip = index - twist * 2048;
    const twistOffset = twist * 18;
    const flipOffset = flip * 18;
    const distance = distances[index] + 1;

    for (let move = 0; move < 18; move++) {
      const next =
        twistMoves[twistOffset + move] * 2048 + flipMoves[flipOffset + move];
      if (distances[next] === 255) {
        distances[next] = distance;
        queue[tail++] = next;
      }
    }
  }

  return distances;
}

function buildPhase2Pruning(
  permutationMoves: Int32Array,
  sliceMoves: Int32Array,
  queue: Int32Array,
): Uint8Array {
  const distances = new Uint8Array(20160 * 24 * 2);
  distances.fill(255);
  distances[0] = 0;

  let head = 0;
  let tail = 1;
  queue[0] = 0;

  while (head < tail) {
    const index = queue[head++];
    const parity = index & 1;
    const combined = index >>> 1;
    const permutation = Math.floor(combined / 24);
    const slice = combined - permutation * 24;
    const permutationOffset = permutation * 18;
    const sliceOffset = slice * 18;
    const distance = distances[index] + 1;

    for (let i = 0; i < PHASE2_MOVES.length; i++) {
      const move = PHASE2_MOVES[i];
      const nextPermutation = permutationMoves[permutationOffset + move];
      const nextSlice = sliceMoves[sliceOffset + move];
      const nextParity = parity ^ MOVE_PARITY[move];
      const next = (nextPermutation * 24 + nextSlice) * 2 + nextParity;

      if (distances[next] === 255) {
        distances[next] = distance;
        queue[tail++] = next;
      }
    }
  }

  return distances;
}

function initTables(): Tables {
  if (cachedTables !== null) return cachedTables;

  const twist = buildMoveTable(2187, getTwist, setTwist);
  const flip = buildMoveTable(2048, getFlip, setFlip);

  const frToBr = buildMoveTable(
    11880,
    getFRtoBR,
    (cube, coordinate) => setPartial(cube.ep, 8, 4, true, coordinate),
  );

  const urfToDlf = buildMoveTable(
    20160,
    getURFtoDLF,
    (cube, coordinate) => setPartial(cube.cp, 0, 6, false, coordinate),
  );

  /*
   * Only phase-two moves index this table recursively. Other moves can
   * produce coordinates beyond 20159; Int32Array preserves those values.
   */
  const urToDf = buildMoveTable(
    20160,
    getURtoDF,
    (cube, coordinate) => setPartial(cube.ep, 0, 6, false, coordinate),
  );

  const urToUl = buildMoveTable(
    1320,
    getURtoUL,
    (cube, coordinate) => setPartial(cube.ep, 0, 3, false, coordinate),
  );

  const ubToDf = buildMoveTable(
    1320,
    getUBtoDF,
    (cube, coordinate) => setPartial(cube.ep, 3, 3, false, coordinate),
  );

  const merge = buildMergeTable();
  const queue = new Int32Array(2187 * 495);
  const sliceTwist = buildPhase1Pruning(2187, twist, frToBr, queue);
  const sliceFlip = buildPhase1Pruning(2048, flip, frToBr, queue);
  const twistFlip = buildTwistFlipPruning(twist, flip);
  const sliceUrfToDlfParity = buildPhase2Pruning(urfToDlf, frToBr, queue);
  const sliceUrToDfParity = buildPhase2Pruning(urToDf, frToBr, queue);

  // Slice-only move table: next slice coord for each (slice, move).
  // The next slice depends only on the current slice (which positions
  // hold slice pieces), so the frToBr entry of the representative with
  // permutation 0 gives it directly. Avoids a division per phase-1 node.
  const sliceMove = new Int32Array(495 * 18);
  for (let s = 0; s < 495; s++) {
    for (let move = 0; move < 18; move++) {
      sliceMove[s * 18 + move] = Math.floor(frToBr[s * 24 * 18 + move] / 24);
    }
  }

  cachedTables = {
    twist,
    flip,
    frToBr,
    urfToDlf,
    urToDf,
    urToUl,
    ubToDf,
    merge,
    sliceTwist,
    sliceFlip,
    twistFlip,
    sliceUrfToDlfParity,
    sliceUrToDfParity,
    sliceMove,
  };

  return cachedTables;
}

function solve(
  cube: Cube,
  maxLength: number,
  nodeBudget: number,
): number[] | null {
  const tables = initTables();

  const twistMoves = tables.twist;
  const flipMoves = tables.flip;
  const sliceMoves = tables.frToBr;
  const cornerMoves = tables.urfToDlf;
  const edgeMoves = tables.urToDf;
  const firstEdgeMoves = tables.urToUl;
  const secondEdgeMoves = tables.ubToDf;
  const merge = tables.merge;

  const twistPruning = tables.sliceTwist;
  const flipPruning = tables.sliceFlip;
  const twistFlipPruning = tables.twistFlip;
  const cornerPruning = tables.sliceUrfToDlfParity;
  const edgePruning = tables.sliceUrToDfParity;
  const sliceMoveTable = tables.sliceMove;

  const initialTwist = getTwist(cube);
  const initialFlip = getFlip(cube);
  const initialFrToBr = getFRtoBR(cube);
  const initialSlice = Math.floor(initialFrToBr / 24);
  const initialParity = permutationParity(cube.cp);
  const initialCorners = getURFtoDLF(cube);
  const initialFirstEdges = getURtoUL(cube);
  const initialSecondEdges = getUBtoDF(cube);

  const movePath = new Int32Array(maxLength + 1);
  let nodes = 0;
  let exhausted = false;
  let bestLength = maxLength + 1;
  let best: number[] | null = null;

  // Early-exit max: as soon as one component exceeds toGo the caller
  // prunes, so the remaining lookups are skipped on pruned nodes.
  function distance1(
    flip: number,
    twist: number,
    slice: number,
    toGo: number,
  ): number {
    let m = twistFlipPruning[twist * 2048 + flip];
    if (m > toGo) return m;
    const a = flipPruning[flip * 495 + slice];
    if (a > m) {
      m = a;
      if (m > toGo) return m;
    }
    const b = twistPruning[twist * 495 + slice];
    if (b > m) m = b;
    return m;
  }

  function distance2(
    edges: number,
    corners: number,
    slice: number,
    parity: number,
    toGo: number,
  ): number {
    let m = edgePruning[(edges * 24 + slice) * 2 + parity];
    if (m > toGo) return m;
    const b = cornerPruning[(corners * 24 + slice) * 2 + parity];
    if (b > m) m = b;
    return m;
  }

  function phase2(
    depth: number,
    toGo: number,
    edges: number,
    corners: number,
    slice: number,
    parity: number,
    lastFace: number,
  ): boolean {
    if (++nodes > nodeBudget) {
      exhausted = true;
      return false;
    }

    if (distance2(edges, corners, slice, parity, toGo) > toGo) return false;
    if (toGo === 0) return true;

    const edgeOffset = edges * 18;
    const cornerOffset = corners * 18;
    const sliceOffset = slice * 18;

    for (let i = 0; i < PHASE2_MOVES.length; i++) {
      const move = PHASE2_MOVES[i];
      const face = Math.floor(move / 3);
      if (lastFace !== 6 && (face === lastFace || face === lastFace - 3)) continue;

      movePath[depth] = move;

      if (
        phase2(
          depth + 1,
          toGo - 1,
          edgeMoves[edgeOffset + move],
          cornerMoves[cornerOffset + move],
          sliceMoves[sliceOffset + move],
          parity ^ MOVE_PARITY[move],
          face,
        )
      ) {
        return true;
      }

      if (exhausted) return false;
    }

    return false;
  }

  function startPhase2(depth: number): void {
    let corners = initialCorners;
    let slice = initialFrToBr;
    let parity = initialParity;
    let firstEdges = initialFirstEdges;
    let secondEdges = initialSecondEdges;

    for (let i = 0; i < depth; i++) {
      const move = movePath[i];
      corners = cornerMoves[corners * 18 + move];
      slice = sliceMoves[slice * 18 + move];
      parity ^= MOVE_PARITY[move];
      firstEdges = firstEdgeMoves[firstEdges * 18 + move];
      secondEdges = secondEdgeMoves[secondEdges * 18 + move];
    }

    if (slice >= 24 || firstEdges >= 336 || secondEdges >= 336) return;

    const edges = merge[firstEdges * 336 + secondEdges];
    if (edges < 0) return;

    const minimum = distance2(edges, corners, slice, parity, bestLength - depth);
    const lastFace = depth === 0 ? 6 : Math.floor(movePath[depth - 1] / 3);

    for (let remaining = minimum; depth + remaining < bestLength; remaining++) {
      if (
        phase2(
          depth,
          remaining,
          edges,
          corners,
          slice,
          parity,
          lastFace,
        )
      ) {
        bestLength = depth + remaining;
        best = Array.from(movePath.subarray(0, bestLength));
        return;
      }

      if (exhausted) return;
    }
  }

  function phase1(
    depth: number,
    toGo: number,
    flip: number,
    twist: number,
    slice: number,
    lastFace: number,
  ): void {
    if (++nodes > nodeBudget) {
      exhausted = true;
      return;
    }

    if (depth + toGo >= bestLength) return;

    const distance = distance1(flip, twist, slice, toGo);
    if (distance > toGo) return;

    if (toGo === 0) {
      if (
        distance === 0 &&
        (depth === 0 || IS_PHASE2_MOVE[movePath[depth - 1]] === 0)
      ) {
        startPhase2(depth);
      }
      return;
    }

    const flipOffset = flip * 18;
    const twistOffset = twist * 18;
    const sliceOffset = slice * 18;

    for (let face = 0; face < 6; face++) {
      if (lastFace !== 6 && (face === lastFace || face === lastFace - 3)) continue;

      const faceOffset = face * 3;
      for (let power = 0; power < 3; power++) {
        const move = faceOffset + power;
        movePath[depth] = move;

        phase1(
          depth + 1,
          toGo - 1,
          flipMoves[flipOffset + move],
          twistMoves[twistOffset + move],
          sliceMoveTable[sliceOffset + move],
          face,
        );

        if (exhausted || depth + toGo >= bestLength) return;
      }
    }
  }

  for (
    let phase1Length = 0;
    phase1Length < bestLength && !exhausted;
    phase1Length++
  ) {
    phase1(
      0,
      phase1Length,
      initialFlip,
      initialTwist,
      initialSlice,
      6,
    );
  }

  return best;
}

function invertSolution(solution: readonly number[]): number[] {
  const result = new Array<number>(solution.length);

  for (let i = 0; i < solution.length; i++) {
    const move = solution[solution.length - 1 - i];
    result[i] = Math.floor(move / 3) * 3 + 2 - move % 3;
  }

  return result;
}

function isSolved(cube: Cube): boolean {
  for (let i = 0; i < 8; i++) {
    if (cube.cp[i] !== i || cube.co[i] !== 0) return false;
  }
  for (let i = 0; i < 12; i++) {
    if (cube.ep[i] !== i || cube.eo[i] !== 0) return false;
  }
  return true;
}

function verifySolution(cube: Cube, solution: readonly number[]): boolean {
  const verification = new Cube();
  verification.cp.set(cube.cp);
  verification.co.set(cube.co);
  verification.ep.set(cube.ep);
  verification.eo.set(cube.eo);

  for (const move of solution) verification.move(move);
  return isSolved(verification);
}

/*
 * Multi-axis portfolio: phase-1 axes (U/D, R/L, F/B) x forward/inverse,
 * each axis reached by relabeling the cube (see ROTATIONS). Views share
 * one incumbent best length: each view is called with maxLength = current
 * best - 1, so it only searches for a strictly shorter solution and
 * prunes hard against the incumbent. Node budgets are split across the
 * views (the identity axis gets the most: it establishes the incumbent
 * the other axes then have to beat). Every candidate is verified against
 * the original cube before it is accepted. Set RUBIK_DEBUG=1 to log each
 * view's result to stderr.
 */
const PORTFOLIO_BUDGETS = [35_000_000, 35_000_000, 6_000_000, 6_000_000, 6_000_000, 6_000_000];
const DEBUG = process.env.RUBIK_DEBUG === "1";

function solvePortfolio(facelets: string, cube: Cube): number[] | null {
  let best: number[] | null = null;

  const consider = (candidate: number[] | null): void => {
    if (candidate === null) return;
    if (!verifySolution(cube, candidate)) return;
    if (best === null || candidate.length < best.length) best = candidate;
  };

  for (let axis = 0; axis < ROTATIONS.length; axis++) {
    const rot = ROTATIONS[axis];
    const rotated =
      axis === 0 ? cube : fromFacelets(relabelFacelets(facelets, rot));
    if (rotated === null) continue;
    const cap = best === null ? 22 : best.length - 1;
    if (cap < 0) break;

    if (PORTFOLIO_BUDGETS[axis * 2] > 0) {
      const forward = solve(rotated, cap, PORTFOLIO_BUDGETS[axis * 2]);
      if (forward !== null) {
        const mapped = conjugateSolution(forward, rot.fmInv);
        if (DEBUG) {
          process.stderr.write(`axis ${axis} forward: ${forward.length} -> ${mapped.length}\n`);
        }
        consider(mapped);
      }
    }

    const cap2 = best === null ? 22 : best.length - 1;
    if (cap2 < 0) break;
    if (PORTFOLIO_BUDGETS[axis * 2 + 1] > 0) {
      const inverseResult = solve(invert(rotated), cap2, PORTFOLIO_BUDGETS[axis * 2 + 1]);
      if (inverseResult !== null) {
        const mapped = conjugateSolution(invertSolution(inverseResult), rot.fmInv);
        if (DEBUG) {
          process.stderr.write(`axis ${axis} inverse: ${inverseResult.length} -> ${mapped.length}\n`);
        }
        consider(mapped);
      }
    }
  }

  return best;
}

function moveName(move: number): string {
  const suffix = move % 3;
  return FACES[Math.floor(move / 3)] +
    (suffix === 0 ? "" : suffix === 1 ? "2" : "'");
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function main(): void {
  const inputDirectory = process.env.MAKEFUN_INPUT_DIR || "/input";
  const outputDirectory = process.env.MAKEFUN_OUTPUT_DIR || "/output";

  let ids: string[];
  try {
    ids = fs.readdirSync(inputDirectory, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
  } catch (error) {
    process.stderr.write(`Cannot read input directory: ${errorMessage(error)}\n`);
    process.exitCode = 1;
    return;
  }

  for (const id of ids) {
    let solution: number[] | null = null;

    try {
      const filename = path.join(inputDirectory, id, "cube.txt");
      const fileInfo = fs.lstatSync(filename);
      if (!fileInfo.isFile() || fileInfo.isSymbolicLink()) {
        throw new Error("cube.txt must be a regular file");
      }

      const facelets = fs.readFileSync(filename, "utf8").trim();
      const cube = fromFacelets(facelets);

      if (cube === null) {
        process.stderr.write(`${id}: invalid cube\n`);
      } else {
        solution = solvePortfolio(facelets, cube);
        if (solution === null) {
          process.stderr.write(`${id}: no solution within the search budgets\n`);
        }
      }
    } catch (error) {
      process.stderr.write(`${id}: ${errorMessage(error)}\n`);
    }

    try {
      const directory = path.join(outputDirectory, id);
      fs.mkdirSync(directory, { recursive: true });
      const text = solution === null ? "" : solution.map(moveName).join(" ");
      fs.writeFileSync(path.join(directory, "solution.txt"), text + "\n", "utf8");
    } catch (error) {
      process.stderr.write(`${id}: cannot write solution: ${errorMessage(error)}\n`);
      process.exitCode = 1;
    }
  }
}

main();
