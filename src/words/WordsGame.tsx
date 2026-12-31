import { effect, signal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { BackButton } from '../shared/BackButton';
import { Confetti } from '../shared/Confetti';
import { haptic } from '../shared/haptics';
import { HowTo } from '../shared/HowTo';
import { NewIcon } from '../shared/icons';
import { sound } from '../shared/sound';
import { load, save } from '../shared/storage';
import { score, TRIES, type Score } from './game';

const KEY = 'words:game:v1';
const saved = load(KEY, { answer: '', guesses: [] as string[], typed: '', streak: 0, solved: 0, seen: [] as string[] });

const answer = signal(saved.answer);
const guesses = signal(saved.guesses);
const typed = signal(saved.typed);
const streak = signal(saved.streak);
const solved = signal(saved.solved);
const message = signal('');
let seen = saved.seen;
effect(() =>
  save(KEY, { answer: answer.value, guesses: guesses.value, typed: typed.value, streak: streak.value, solved: solved.value, seen }),
);

// The word lists are their own chunk: precached, but only parsed when needed.
let bank: { answers: string[]; guesses: Set<string> } | null = null;
const loadBank = async () => {
  if (!bank) {
    const words = (await import('./words.json')).default;
    bank = { answers: words.answers, guesses: new Set(words.guesses.split(' ')) };
  }
  return bank;
};

const won = () => guesses.value.at(-1) === answer.value && answer.value !== '';
const over = () => won() || guesses.value.length >= TRIES;

async function next() {
  const { answers } = await loadBank();
  let fresh = answers.filter((w) => !seen.includes(w));
  if (!fresh.length) {
    seen = [];
    fresh = answers;
  }
  // Giving up on a word part way breaks the streak.
  if (guesses.value.length && !over()) streak.value = 0;
  const word = fresh[Math.floor(Math.random() * fresh.length)];
  seen = [...seen.slice(-1500), word];
  guesses.value = [];
  typed.value = '';
  message.value = '';
  answer.value = word;
}

function press(key: string) {
  if (!answer.value || over() || !bank) return;
  message.value = '';
  if (key === 'back') typed.value = typed.value.slice(0, -1);
  else if (key === 'enter') {
    const word = typed.value;
    if (word.length < 5) return void (message.value = 'Not enough letters');
    if (!bank.guesses.has(word)) {
      haptic.conflict();
      sound.conflict();
      return void (message.value = 'Not in the word list');
    }
    guesses.value = [...guesses.value, word];
    typed.value = '';
    if (won()) {
      haptic.win();
      sound.win();
      streak.value++;
      solved.value++;
    } else if (over()) streak.value = 0;
  } else if (typed.value.length < 5) {
    typed.value += key;
    sound.mark();
  }
}

const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const RANK: Record<Score, number> = { miss: 0, near: 1, hit: 2 };

export function WordsGame() {
  useEffect(() => {
    void loadBank().then(() => (answer.value ? undefined : next()));
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^[a-z]$/i.test(e.key)) press(e.key.toLowerCase());
      else if (e.key === 'Enter') press('enter');
      else if (e.key === 'Backspace') press('back');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const scored = guesses.value.map((g) => score(g, answer.value));
  const best: Record<string, Score> = {};
  guesses.value.forEach((g, row) =>
    [...g].forEach((letter, i) => {
      const s = scored[row][i];
      if (!best[letter] || RANK[s] > RANK[best[letter]]) best[letter] = s;
    }),
  );
  const key = (id: string, label: string, wide = false) => (
    <button
      key={id}
      class={`key${wide ? ' key--wide' : ''}${best[id] ? ` key--${best[id]}` : ''}`}
      aria-label={id === 'back' ? 'Delete' : id === 'enter' ? 'Enter' : id}
      onPointerDown={() => haptic.tap()}
      onClick={() => press(id)}
    >
      {label}
    </button>
  );

  return (
    <div class="app">
      <header class="top">
        <div class="top__left">
          <BackButton />
          <HowTo game="words" />
        </div>
        <div class="chip">Words</div>
        <div class="timer">
          {streak.value}
          <small>streak</small>
        </div>
      </header>
      <main class="stage stage--words">
        <div class="words" role="grid" aria-label="Guesses">
          {Array.from({ length: TRIES }, (_, row) => {
            const word = guesses.value[row] ?? (row === guesses.value.length ? typed.value : '');
            return (
              <div key={row} class="words__row">
                {[0, 1, 2, 3, 4].map((i) => {
                  const s = scored[row]?.[i];
                  return (
                    <div
                      key={i}
                      class={`words__tile${s ? ` words__tile--${s}` : word[i] ? ' words__tile--typed' : ''}`}
                      style={{ '--d': `${i * 110}ms` }}
                      aria-label={s ? `${word[i]} ${s}` : word[i]}
                    >
                      {word[i] ?? ''}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
        <div class="words__message" role="status">
          {over() ? (won() ? 'Got it!' : `It was ${answer.value.toUpperCase()}`) : message.value}
        </div>
      </main>
      {won() && <Confetti />}
      {over() ? (
        <div class="words__next">
          <button class="btn btn--primary" onPointerDown={() => haptic.tap()} onClick={() => void next()}>
            <NewIcon /> Next word
          </button>
          <small>{solved.value} solved</small>
        </div>
      ) : (
        <div class="keyboard">
          {ROWS.map((row, r) => (
            <div key={r} class="keyboard__row">
              {r === 2 && key('enter', 'Enter', true)}
              {[...row].map((letter) => key(letter, letter))}
              {r === 2 && key('back', '⌫', true)}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
