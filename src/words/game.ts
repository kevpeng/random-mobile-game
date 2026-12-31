/** Words: find a five-letter word in six tries. */
export type Score = 'hit' | 'near' | 'miss';

/** Each letter of a guess: right place, elsewhere in the word, or neither. */
export function score(guess: string, answer: string): Score[] {
  const out: Score[] = new Array(guess.length).fill('miss');
  const left: Record<string, number> = {};
  for (let i = 0; i < answer.length; i++) {
    if (guess[i] === answer[i]) out[i] = 'hit';
    else left[answer[i]] = (left[answer[i]] ?? 0) + 1;
  }
  // A repeated letter is only marked as often as the answer has it.
  for (let i = 0; i < guess.length; i++) {
    if (out[i] !== 'hit' && left[guess[i]]) {
      out[i] = 'near';
      left[guess[i]]--;
    }
  }
  return out;
}

export const TRIES = 6;
