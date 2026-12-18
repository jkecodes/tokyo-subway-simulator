# Cabin reflections on open track

The original global indirect-light source was always `dresden_station_night.hdr`, except for a local platform probe near a station on high/HDR settings. Daylight changed its brightness, not its content. The rolling-stock coating also painted station light channels/columns even far from any platform. The automatic indoor side-window reflection had the same strength at noon as at night.

RailWorld now chooses the indirect source using **the camera's distance along its directional course**, not the leading car or the sign of its altitude. Open track uses the existing day or dusk sky, aligned to the world. Night uses the dimmed dusk sky, not a night station. A fixed panorama is prefiltered once per sky preset for routes that go outdoors. Cubemap faces match the existing 256 px station probe, reuse one outdoor render target, and are released at teardown. No rolling per-frame scene capture was added. At portals, the old probe fades away before the new one fades in; direct sun, cabin lamps and independently captured local platform probes remain active. Platform-specific bands follow station proximity. Bright windows return less of the opposite cabin's ghost image by day, more at night. Gangway glass, LCD textures, and screen text are unchanged.

## Reproduce

On the branch, run `npm test`, `npm run build`, and `npm run dev`. With Playwright Chromium installed (or `CHROME` pointing at Chromium), run:

- `node scripts/check-cabin-reflections.mjs`: same JE car, eye point, full-resolution original HDRs, actual train shaders and Film, excluding surrounding meshes to isolate reflectance. Set `FRAMES` to save captures.
- `node scripts/cabin-route-ride.mjs`: actual JE consist, RailWorld loader and complete route scenery. Starts in the tunnel and moves the passenger camera to the viaduct. No changes to production modules. `QA_MATERIALS` optionally substitutes reduced wall/floor JPGs for a constrained software GPU; all three panorama files retain original resolution.
- `node scripts/check-gangway-glass.mjs`: tests line of sight in both directions through consecutive real saloon windows.

| Camera position | Base 6aa8d33 indirect environment | After |
| --- | --- | --- |
| Keiyo, model 4,550 m, tunnel/day | Night station, .065 | Night station, .065 |
| Keiyo, model 5,700 m, viaduct/day | Night station, .425 | Day sky, .46 |
| Same viaduct at night | Night station, .07508 | Dim dusk sky, .026 |

321 unit/integration tests and production build passed. Chromium/SwiftShader at 480×300, low quality: isolated matched-car daylight viaduct images differed by >12 RGB sum on 59,222 pixels; tunnel reference on only 67 pixels. Full-world run also confirmed the correct active environment at all three positions (reduced station JPGs). Original gangway check: two transparent panes, zero opaque blockers and 15,840 changed pixels in both directions when the adjacent coach was hidden. This is a lighting approximation, not a ray-traced mirror of individual buildings, nor an all-routes or GPU performance benchmark.
