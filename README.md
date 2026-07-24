# Pile

A keyboard-first logger for cataloguing a Magic: The Gathering collection off a physical pile, with
Moxfield-compatible export. No backend — card data comes from the [Scryfall API](https://scryfall.com/docs/api)
and everything you log is saved to `localStorage` in your browser.

## The loop

Lock a set code, type a collector number, press Enter. The card preview resolves as you type
(debounced 250ms) and Enter adds it and refocuses the input, so a pile can be logged without ever
touching the mouse.

Foil, condition and language are sticky — set once per pile, not per card. Identical cards
(same set + collector number + foil + condition + language) merge into one row with a higher count.

## Keyboard

| Key | Action |
|---|---|
| `Enter` | Add 1 of the previewed card |
| `⇧Enter` | Add the counter quantity |
| `↑` / `↓` | Counter up / down |
| `F` | Toggle foil (empty input only) |
| `⌘Z` / `Ctrl+Z` | Undo last add |
| `Esc` | Clear the input |
| `⌥F` | Toggle foil (anywhere) |
| `⌥C` | Cycle condition |
| `⌥G` | Toggle EN / FR |
| `⌥L` | Lock / unlock set |
| `⌥S` | Edit set code |
| `⌥V` | Voice entry on / off |
| `⌥K` | Collapse the collection panel |

Any stray keystroke while focus is loose snaps back to the entry input.

## Voice entry

Opt-in per session (`⌥V`), Chrome/Edge only — it uses the Web Speech API. The enabled state is
deliberately not persisted, so reloading never opens your microphone.

It parses how collector numbers are actually spoken, not just clean digits:

| You say | You get |
|---|---|
| `three forty eight` | 348 |
| `three hundred forty eight` | 348 |
| `two oh five` | 205 |
| `trois cent quarante-huit` | 348 |
| `quatre-vingt-douze` | 92 |
| `l t c 348` / `el tee cee 348` | LTC 348 |
| `twelve a` | 12a |
| `s one` | S1 |
| `348 star` | 348★ |

Saying a set code overrides the locked set for that one card. Saying "undo" (or "annuler") undoes
the last add.

## Not losing your collection

Everything lives in `localStorage`, which is per-origin — the dev server and the deployed site
have **separate** collections, and clearing browser data wipes it.

So the app defends itself:

- **Automatic snapshots** — a rolling set of up to 12, kept while you log, plus one as the page
  closes. `Export ▸ Restore…` lists them with card counts and timestamps.
- **Rescue on load** — if a build cannot read rows that are already saved, the original bytes are
  copied to a snapshot *before* anything is written, and a banner says so. A schema change can
  never silently eat the pile.
- **Save failures are reported**, never swallowed. If storage is full the app says so loudly rather
  than quietly not saving.
- **Back up to file** — a full `.json` you can keep. Restoring it **merges** by default (higher
  count per card wins), so re-importing the same backup is a no-op instead of doubling everything.

Snapshots share the browser's storage, so a file backup is still the only thing that survives
clearing site data or moving between machines.

## Export

- **Download CSV** — Moxfield importer columns: `Count,Name,Edition,Condition,Language,Foil,Collector Number`
- **Copy for Moxfield** — text format: `1 Card Name (LTC) 348 *F*`

## Accessibility

The colour ramp is split by role and verified against WCAG 2.1 AA: text tokens clear 4.5:1 on every
surface they sit on, and interactive control borders clear 3:1. See the comment at the top of
`src/index.css`.

## Development

```bash
npm install
npm run dev
```

Built with React, Vite, TypeScript and Tailwind. Deployed to GitHub Pages by
`.github/workflows/deploy.yml` on every push to `main`.
