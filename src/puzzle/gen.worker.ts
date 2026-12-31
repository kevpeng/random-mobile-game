import { generate, type GameId } from './generate';

self.onmessage = (e: MessageEvent<{ id: number; game: GameId; variant: string; seed: number }>) => {
  const { id, game, variant, seed } = e.data;
  (self as unknown as Worker).postMessage({ id, puzzle: generate(game, variant, seed) });
};
