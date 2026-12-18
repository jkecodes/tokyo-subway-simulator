# What passengers hear

A departure names the current line, service when known, destination and **next
scheduled stop**, with the count of skipped platforms. Approaches announce
verified transfers and the next operator at a through-service boundary. The
two seams on the Mitaka–Tsudanuma run work in either direction. A modeled
boundary is not announced as the real terminus of a train continuing off the
map. This is synthesized passenger information, not a live rail operator PA.

* Service, calls, direction and destination come from this ride's simulation.
  Unknown feed categories are not called local. Fictional line labels match
  the game's identity system; F-Liner, S-TRAIN and TH Liner keep their names.
* Transfer facts are the service picker's station graph and source index
  (`src/station-picker/transfer-evidence.ts`, identical to picker e286ced).
  Same paid area and documented out-of-gate transfers qualify; a public
  corridor or a matching station name alone does not. Coverage is not exhaustive.
* Door sides are spoken only when a separately checked direction table and the
  game's physical door agree. The ten audited station/line pairs (20 directions)
  and source slugs are in `src/pa/sides.ts`: append the slug to
  <https://origuchi.webtool-japan.com/stations/>. These are standard calls,
  not a guarantee of a particular platform on disrupted services. Generated
  JR/Tokyu defaults and conflicting directions are intentionally silent.
* Each announcement begins with an original two-tone Web Audio signal.
  Japanese and English use the device's Web Speech voices (Japanese and
  Traditional Chinese when the HUD is zh-Hant). Captions use the interface
  language and stay available when muted. Without an installed voice the short
  tone and captions still work. No railway recordings, stock melodies or
  files from the reference LCD project are bundled.
* Repeated simulation events do not replay the announcement. Pause, map and
  exit cancel queued speech; platform pedestrians do not keep hearing an
  onboard PA from a train they left. The HUD's visibility applies to captions.
  PA uses the existing volume/mute preference rather than owning hotkeys.

Run `npm test`, `npm run build` and, with `npm run dev` running,
`node scripts/test-passenger-pa.mjs`. Set `CHROME` if needed. The browser
check boards via the route card, advances actual simulation events and checks
native speech submissions, captions, mute and a real offline PCM rendering
of the original cue. Software-only runners may use `PA_TEST_NO_SCENE=1`
to omit the unrelated WebGL scenery. Speech pronunciation is device-dependent.
