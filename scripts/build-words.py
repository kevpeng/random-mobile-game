"""Builds src/words/words.json.

Run `npm pack wordlist-english an-array-of-english-words` in an empty folder,
unpack each into a folder named after it, then:

    python3 scripts/build-words.py <that folder>

wordlist-english (SCOWL, grouped by how common a word is) gives the answers;
an-array-of-english-words (MIT) gives the guesses that are accepted.
"""
import json, re, sys
from pathlib import Path

src = Path(sys.argv[1])
five = re.compile(r'^[a-z]{5}$')

def scowl(*levels):
    out = set()
    for level in levels:
        for name in ('english', 'american'):
            out |= set(json.loads((src / 'wordlist-english' / f'{name}-words-{level}.json').read_text()))
    return out

everyday = scowl(10, 20, 35)
known = scowl(10, 20, 35, 40, 50)
# Kept out of the answers (still fine as guesses).
rude = set('bitch whore penis pussy slave nigga negro dildo semen rapes raped horny slut porno boobs fucks shits'.split())

def inflected(w):
    """Plurals and past tenses make dull answers."""
    if w.endswith('s') and not w.endswith('ss') and (w[:-1] in known or (w.endswith('es') and w[:-2] in known)):
        return True
    return w.endswith('ed') and (w[:-2] in known or w[:-1] in known)

answers = sorted(w for w in everyday if five.match(w) and w not in rude and not inflected(w))
allowed = json.loads((src / 'an-array-of-english-words' / 'index.json').read_text())
guesses = sorted({w for w in allowed if five.match(w)} | set(answers))
out = Path(__file__).parent.parent / 'src/words/words.json'
out.write_text(json.dumps({'answers': answers, 'guesses': ' '.join(guesses)}, separators=(',', ':')))
print(len(answers), 'answers,', len(guesses), 'guesses')
