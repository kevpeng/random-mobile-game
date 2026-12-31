import { useSignal } from '@preact/signals';
import { haptic } from './haptics';

export type HowToId = 'queens' | 'sort' | 'mob' | 'duo' | 'trail' | 'sudoku' | 'nonogram' | 'mines' | 'chess';

export const HOW_TO: Record<HowToId, { goal: string; steps: string[] }> = {
  queens: {
    goal: 'Place one crown in every row, column and colour region.',
    steps: [
      'Crowns can never touch each other, not even diagonally.',
      'Tap once for ✕, twice for a crown, three times to clear.',
      'Drag to mark many ✕s at once.',
      'In Hard mode there are no ✕s: a tap places or removes a crown.',
    ],
  },
  sort: {
    goal: 'Sort the balls so every tube holds a single colour.',
    steps: [
      'Tap a tube to lift its top balls, then tap another tube to drop them. Or drag them across.',
      'Balls only go onto the same colour or into an empty tube.',
      'Hint shows a good move, and tells you if you are stuck.',
    ],
  },
  mob: {
    goal: 'Survive every wave of the crowd.',
    steps: [
      'Your gun fires by itself. Drag to aim and move.',
      'Steer into blue gates as they roll in: × means more bullets, + means faster fire.',
      'Dodge the red gates.',
      'Spend the coins you win on upgrades.',
    ],
  },
  duo: {
    goal: 'Fill every square with a sun or a moon.',
    steps: [
      'Each row and column has as many suns as moons.',
      'Never three alike next to each other in a line.',
      'Squares joined by = match. Squares joined by × differ.',
      'Tap a square to go from sun to moon to empty.',
    ],
  },
  trail: {
    goal: 'Draw one path that fills every square.',
    steps: [
      'Start on 1 and drag through the numbers in order.',
      'The path must finish on the highest number.',
      'Drag back over the path, or tap it, to rewind.',
    ],
  },
  sudoku: {
    goal: 'Fill the grid so no digit repeats.',
    steps: [
      'Every row, column and box holds each digit exactly once.',
      'Tap a square, then a number.',
      'Turn on Notes to pencil in possibilities.',
      'Mini is a 6×6 grid using 1 to 6.',
    ],
  },
  nonogram: {
    goal: 'Shade squares to reveal the picture.',
    steps: [
      'The numbers beside a row or column are the lengths of its shaded runs, in order.',
      'Runs are separated by at least one empty square.',
      'Each tap goes from empty to ✕ to shaded and back.',
      'Drag to give many squares the same mark. A clue fades when its line matches.',
    ],
  },
  mines: {
    goal: 'Open every square that does not hide a mine.',
    steps: [
      'A number counts the mines in the eight squares around it.',
      'Tap to dig. Long-press to plant a flag, or switch with the Dig/Flag button.',
      'Tap a number that has all its flags to open the rest around it.',
      'No guessing needed: logic always finds the next safe square.',
    ],
  },
  chess: {
    goal: 'Find the best move in a real game position.',
    steps: [
      'Your opponent moves first, then it is your turn.',
      'Drag a piece, or tap it and then tap a square.',
      'A puzzle can take several moves. Any checkmate counts when mate is the goal.',
      'Hint shows the piece, then the square.',
    ],
  },
};

/** The "?" in a game's header, and the card it opens. */
export function HowTo(props: { game: HowToId }) {
  const open = useSignal(false);
  const { goal, steps } = HOW_TO[props.game];
  const press = () => haptic.tap();
  return (
    <>
      <button class="help" aria-label="How to play" onPointerDown={press} onClick={() => (open.value = true)}>
        ?
      </button>
      {open.value && (
        <div class="sheet-backdrop" onClick={() => (open.value = false)}>
          <div class="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="How to play">
            <div class="sheet__grip" />
            <h2>How to play</h2>
            <p class="howto__goal">{goal}</p>
            <ul class="howto">
              {steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ul>
            <button class="btn btn--primary" onPointerDown={press} onClick={() => (open.value = false)}>
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
