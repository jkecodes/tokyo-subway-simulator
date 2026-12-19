# Passenger announcement voice

The in-car announcement is spoken by the browser's speech engine (`speechSynthesis`); no railway
recordings are used.

## Always Japanese, then English

The voice reads the Japanese sentence and then the English one, like the real trains. Switching the
game's UI language (日本語 / English / 繁體中文) no longer changes what is announced. The Traditional
Chinese sentence is still built (`announcementText`) but not voiced. Code: `spokenLines` in
`src/pa/passenger-pa.ts`.

## Readings

Speech engines guess kanji readings and often get station names wrong (三田 read as さんだ, 行き as
いき). The Japanese sentence therefore has two forms: `text` (shown, kanji) and `say` (voiced), in which
every station, line and service name is replaced by its kana (`spokenJa` in `src/pa/readings.ts`,
longest names first so 新宿三丁目 is not read as 新宿 + 三丁目).

- **Stations (644, all in `public/data/rail.json`):** the stop rows' own `kana` (418 names), plus
  `docs/pa/station-kana.tsv` for the 226 rows that have none (mostly Tokyo Metro / Toei).
  `node scripts/pa/build-readings.mjs` writes `src/pa/readings.generated.ts`; `--check` fails when it is
  stale. Every reading was compared with the stop row's English romanization; the only differences
  are spelling conventions (tch/cch, Ookayama) and English words (Airport, Terminal, Hills, Center).
- **Lines:** the game shows fictional line names (`src/identity.ts`); `lineKana` gives their readings.
  These are the game's own names, so the readings are the game's choice.
- **Services:** `serviceKana` (各駅停車, 快特, 通勤特快, …).

`tests/announce-speech.test.mjs` fails if a station or displayed line name has no reading, or if the
voice order depends on the UI language.

Not verified by ear: no browser or speech engine runs in the build environment. How a given voice
pronounces the kana (pitch accent, pauses) depends on the voices installed on the player's device.
