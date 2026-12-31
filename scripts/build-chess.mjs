// Picks a few thousand puzzles from the Lichess puzzle database (CC0) and
// writes src/chess/puzzles.json, which ships with the app.
//
//   npm run assets:chess
//
// Reads the CSV on stdin. The download is zstd-compressed in a way Node's own
// decoder can't read, so the npm script pipes it through `zstd`.
import { writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';

const LEVELS = [
  ['easy', 0, 1100],
  ['medium', 1100, 1500],
  ['hard', 1500, 1900],
  ['expert', 1900, 2400],
];
const PER_LEVEL = 800;

// Seeded, so re-running on the same database gives the same set.
let seed = 1;
const random = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);

const picked = LEVELS.map(() => ({ seen: 0, list: [] }));
for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
  // PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes,…
  const [id, fen, moves, rating, deviation, popularity, plays, themes] = line.split(',');
  if (!(+popularity >= 90 && +plays >= 1000 && +deviation <= 80)) continue;
  if (moves.split(' ').length > 8) continue;
  const level = LEVELS.findIndex(([, lo, hi]) => +rating >= lo && +rating < hi);
  if (level < 0) continue;
  // Reservoir sampling: every good puzzle has the same chance.
  const bucket = picked[level];
  const puzzle = [id, fen, moves, +rating, themes.includes('mate') ? 1 : 0];
  if (bucket.list.length < PER_LEVEL) bucket.list.push(puzzle);
  else {
    const k = Math.floor(random() * (bucket.seen + 1));
    if (k < PER_LEVEL) bucket.list[k] = puzzle;
  }
  bucket.seen++;
}

if (picked.some((b) => !b.list.length)) throw new Error('No puzzles read: is the download complete?');
const out = Object.fromEntries(LEVELS.map(([name], i) => [name, picked[i].list]));
writeFileSync(new globalThis.URL('../src/chess/puzzles.json', import.meta.url), JSON.stringify(out));
console.log(LEVELS.map(([name], i) => `${name}: ${picked[i].list.length} of ${picked[i].seen}`).join(', '));
