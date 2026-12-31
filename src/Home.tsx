import { MobCardArt } from './mob/ui/art';
import { Moon, Sun } from './puzzle/ui/DuoGame';
import { haptic } from './shared/haptics';
import { route, type Route } from './shared/settings';
import { checkForUpdate, forceRefresh, liveCommit, updateStatus, type UpdateStatus } from './shared/update';

function QueensArt() {
  const regions = [0, 0, 1, 1, 0, 2, 2, 1, 3, 3, 2, 1, 3, 3, 2, 2];
  return (
    <div class="art art--queens">
      {regions.map((r, i) => (
        <span key={i} style={{ background: `var(--r${[0, 1, 2, 3][r]})` }}>
          {i === 1 || i === 7 || i === 8 || i === 14 ? '♛' : ''}
        </span>
      ))}
    </div>
  );
}

function SortArt() {
  const tubes = [[0, 1, 0], [1, 2, 2], [2, 0, 1], []];
  return (
    <div class="art art--sort">
      {tubes.map((t, i) => (
        <div key={i} class="art__tube">
          {t.map((c, j) => (
            <i key={j} style={{ background: `var(--c${c * 3})` }} />
          ))}
        </div>
      ))}
    </div>
  );
}

function DuoArt() {
  return (
    <div class="art art--duo">
      {[1, 2, 2, 1].map((v, i) => (
        <span key={i}>{v === 1 ? <Sun /> : <Moon />}</span>
      ))}
    </div>
  );
}

function TrailArt() {
  return (
    <svg class="art art--trail" viewBox="0 0 4 4" aria-hidden="true">
      <polyline points=".6,.6 3.4,.6 3.4,2 .6,2 .6,3.4 3.4,3.4" />
      <circle cx=".6" cy=".6" r=".45" />
      <circle cx="3.4" cy="3.4" r=".45" />
    </svg>
  );
}

function SudokuArt() {
  return (
    <div class="art art--sudoku">
      {[5, '', 3, '', 7, '', 1, '', 9].map((v, i) => (
        <span key={i}>{v}</span>
      ))}
    </div>
  );
}

function NonogramArt() {
  return (
    <div class="art art--nono">
      {[0, 1, 0, 1, 0, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1, 1, 0, 0, 0, 1, 0, 0].map((v, i) => (
        <span key={i} class={v ? 'on' : ''} />
      ))}
    </div>
  );
}

function MinesArt() {
  return (
    <div class="art art--sudoku">
      {['1', '⚑', '1', '1', '2', '2', '', '1', '⚑'].map((v, i) => (
        <span key={i}>{v}</span>
      ))}
    </div>
  );
}

function ChessArt() {
  return (
    <div class="art art--chess">
      <span>♞{'\uFE0E'}</span>
    </div>
  );
}

const Art = (props: { children: preact.ComponentChildren; class?: string }) => (
  <svg class={`art art--svg ${props.class ?? ''}`} viewBox="0 0 60 60" aria-hidden="true">
    {props.children}
  </svg>
);
const BridgesArt = () => (
  <Art>
    <path d="M14 14H46M14 14V46M43 14V46M49 14V46" stroke="currentColor" stroke-width="3" />
    {[[14, 14], [46, 14], [14, 46], [46, 46]].map(([x, y]) => (
      <circle key={`${x}${y}`} cx={x} cy={y} r="9" fill="var(--surface)" stroke="currentColor" stroke-width="3" />
    ))}
  </Art>
);
const LoopArt = () => (
  <Art>
    <path d="M12 12H48V30H30V48H12Z" fill="none" stroke="#10b981" stroke-width="6" stroke-linejoin="round" />
    {[12, 30, 48].flatMap((x) => [12, 30, 48].map((y) => <circle key={`${x}${y}`} cx={x} cy={y} r="3" fill="currentColor" />))}
  </Art>
);
const CalcArt = () => (
  <Art>
    <path d="M6 6H54V54H6ZM30 6V54M30 30H54" fill="none" stroke="currentColor" stroke-width="3" />
    <text x="18" y="38" class="art__big">×</text>
    <text x="42" y="25" class="art__big">+</text>
    <text x="42" y="49" class="art__big">÷</text>
  </Art>
);
const LinkArt = () => (
  <Art>
    <path d="M14 14V46H34" fill="none" stroke="var(--c0)" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" />
    <path d="M30 14H46V46" fill="none" stroke="var(--c6)" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" />
    {[[14, 14, 0], [34, 46, 0], [30, 14, 6], [46, 46, 6]].map(([x, y, c]) => (
      <circle key={`${x}${y}`} cx={x} cy={y} r="8" fill={`var(--c${c})`} />
    ))}
  </Art>
);
const FreecellArt = () => (
  <Art>
    <rect x="8" y="10" width="28" height="40" rx="5" fill="var(--surface)" stroke="currentColor" stroke-width="2" transform="rotate(-10 22 30)" />
    <rect x="24" y="12" width="28" height="40" rx="5" fill="#fff" stroke="#1d1b18" stroke-width="2" />
    <text x="38" y="34" class="art__big" style={{ fill: '#dc2626' }}>♥︎</text>
  </Art>
);
const MergeArt = () => (
  <Art>
    {[['#eee4da', 6, 6], ['#f2b179', 32, 6], ['#f65e3b', 6, 32], ['#edc22e', 32, 32]].map(([fill, x, y]) => (
      <rect key={fill} x={x} y={y} width="22" height="22" rx="4" fill={String(fill)} />
    ))}
    <text x="30" y="31" class="art__big" style={{ fill: '#1d1b18', fontSize: '15px' }}>2048</text>
  </Art>
);
const WordsArt = () => (
  <Art>
    {['#16a34a', '#eab308', '#6b7280'].map((fill, i) => (
      <rect key={fill} x={3 + i * 19} y="21" width="16" height="18" rx="3" fill={fill} />
    ))}
    {['A', 'B', 'C'].map((letter, i) => (
      <text key={letter} x={11 + i * 19} y="31" class="art__big" style={{ fill: '#fff', fontSize: '12px' }}>{letter}</text>
    ))}
  </Art>
);

const GAMES: { id: Route; name: string; blurb: string; Art: () => preact.JSX.Element }[] = [
  { id: 'queens', name: 'Queens', blurb: 'One crown per row, column and colour.', Art: QueensArt },
  { id: 'sort', name: 'Sort', blurb: 'Stack every colour into its own tube.', Art: SortArt },
  { id: 'duo', name: 'Duo', blurb: 'Balance suns and moons.', Art: DuoArt },
  { id: 'trail', name: 'Trail', blurb: 'Drag one path through every cell.', Art: TrailArt },
  { id: 'sudoku', name: 'Sudoku', blurb: 'The classic, from 6×6 to hard.', Art: SudokuArt },
  { id: 'nonogram', name: 'Nonogram', blurb: 'Use the numbers to reveal a picture.', Art: NonogramArt },
  { id: 'mines', name: 'Mines', blurb: 'Minesweeper with no guessing.', Art: MinesArt },
  { id: 'chess', name: 'Chess', blurb: 'Find the winning move.', Art: ChessArt },
  { id: 'bridges', name: 'Bridges', blurb: 'Join the islands.', Art: BridgesArt },
  { id: 'loop', name: 'Loop', blurb: 'One loop from number clues.', Art: LoopArt },
  { id: 'calc', name: 'Calc', blurb: 'Make each cage add up.', Art: CalcArt },
  { id: 'link', name: 'Link', blurb: 'Connect the colours.', Art: LinkArt },
  { id: 'merge', name: '2048', blurb: 'Slide and merge.', Art: MergeArt },
  { id: 'words', name: 'Words', blurb: 'Five letters, six tries.', Art: WordsArt },
  { id: 'freecell', name: 'FreeCell', blurb: 'Solitaire you can always win.', Art: FreecellArt },
  { id: 'mob', name: 'Mob', blurb: 'Multiply your army and topple the tower.', Art: MobCardArt },
];

const STATUS_TEXT: Record<UpdateStatus, string> = {
  idle: '',
  checking: 'Checking for updates…',
  latest: 'Up to date',
  updating: 'Updating…',
  offline: 'Offline — showing the saved version',
  unknown: "Couldn't read the live version",
  broken: 'The live site is broken right now — keeping your saved copy',
};

function UpdateBar() {
  const status = updateStatus.value;
  const live = liveCommit.value;
  const text = status === 'updating' && live ? `Updating to ${live}…` : STATUS_TEXT[status];
  return (
    <div class="home__version">
      <p>
        Build {__APP_VERSION__}
        {text && <span> · {text}</span>}
      </p>
      <div class="home__update">
        <button onPointerDown={() => haptic.tap()} onClick={() => void checkForUpdate()} disabled={status === 'checking' || status === 'updating'}>
          Check for updates
        </button>
        <button onPointerDown={() => haptic.tap()} onClick={() => void forceRefresh()}>
          Force refresh
        </button>
      </div>
    </div>
  );
}

export function Home() {
  return (
    <div class="app home">
      <h1 class="home__title">Puzzles</h1>
      <div class="home__list">
        {GAMES.map(({ id, name, blurb, Art }) => (
          <button key={id} class="game-card" onPointerDown={() => haptic.tap()} onClick={() => (route.value = id)}>
            <Art />
            <div>
              <b>{name}</b>
              <small>{blurb}</small>
            </div>
          </button>
        ))}
      </div>
      <UpdateBar />
    </div>
  );
}
