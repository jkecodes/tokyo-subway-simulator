# Platform fixes (p13): trains popping in and out, furniture collision

Branch `claude/p13-platform-fixes`, based on `claude/p12-trackside` f045701. Headless work only:
no browser was run, so nothing here is a visual check.

## A. Trains at the platform appearing and disappearing

### Causes found (line numbers are f045701)

1. **Own-direction handoff at 80 m** (`src/scene/world.ts` 178, 185–186). The platform's own
   track carries one consist. The next timetable run could only start once the previous one was
   `st.half + halfTrain + 80` m along, and the previous one was then deleted. 80 m past the platform
   end is well in sight: the departing train vanished in the tunnel (Ginza 銀座 G09, viewer at the
   rear end: gone 186 m away; underground everything is fogged only from about 240 m) or in the
   open (秋葉原 J03: gone 750–980 m away, open-air fog only hides things from about 1.5 km).
2. **Late starts placed the train at the platform** (same lines). The next run's approach window
   (`runPose`, 40 s from 608 m) often opened while the previous train had not yet cleared those
   80 m. When it finally cleared, `runPose` was evaluated at a time already near or past
   arrival, so the new train was put down a few metres from its stop or already standing with its
   doors open. G09 after alighting at 10:17: a train appeared 5 m from its stop. Coming down the
   stairs to 秋葉原 J03 (`absent`), a train appeared standing in the platform (0 m).
3. **Approaches started in sight** (`dispatch.ts runPose`): the 608 m approach starts in plain view
   on an open-air platform (J03: 382–612 m away). At a course's first station the approach began
   behind the end of the modelled track, where every frame clamps to one point (course.ts
   `margin` 500 m), so the cars appeared at about 400 m (中野 T01) stacked on each other.
4. **Opposite traffic judged from the own train, not the camera**
   (`world.ts` 1060 `traffic.update(this.sim.position, …)`, `traffic.ts` 93–108). While the player
   stands on a platform, the own train drives off; the opposite train's window (−180 m … +355 m
   around *that train*, and hidden beyond 480 m) slid away with it, so an opposite train standing at
   the player's platform vanished car by car (G09: 9 car changes on the platform in 15 min; J03:
   17), and came back when a new own train was placed.
5. **One opposite model for every opposite train** (`traffic.ts` 93): only the nearest opposite
   consist had a model; when the choice switched, the model jumped from one train to another (one
   disappears, another appears).
6. **Opposite traffic on the wrong clock** (`world.ts` 1060 `sim.elapsed`): a simulation's clock
   stops in its `end` phase and while the own train is `absent`, and every new run restarts it from
   the service clock, so opposite trains froze, then leapt forward.
7. **Opposite trains deleted at the terminus** (`traffic.ts` 82): 22 s after reaching the course's
   first station an opposite train was removed in front of the player.
8. **Tube lines: opposite cars switched on 5–7 m inside the platform** (`traffic.ts` 107): where the
   opposite track has its own bore, a car was drawn only once its centre was within `half + 3` m of
   the platform centre.

Not causes: train cars are ordinary meshes in car-local geometry placed every frame (no world-space
merging, no instancing, no LOD swap), so frustum culling bounds are correct; `refreshIdentity`
rebuilds models in place.

### What changed

* `src/platform-service/sight.ts`: the sight limit. 240 m when the camera is underground, 1500 m in
  the open, from the scene fog (comments give the numbers). Distance only: curves, buildings and
  tunnel walls are not credited, so it is conservative.
* `src/platform-service/stage.ts` (`ServiceStage`, which `RailWorld` now extends; the logic moved
  out of world.ts so it can be tested headless):
  * every run is first placed out of sight of the whole platform: `approachFor` (at least 608 m,
    and `half + halfTrain + sight + 10 m`), with a constant-speed lead-in before `runPose`'s braking
    curve where that is further than 608 m;
  * at an origin terminus with too little track behind it (open-air 渋谷 G01, 中野 T01, …) trains
    come in from ahead, along the line, and only once everything on that track is out of sight;
  * a run that cannot start on time (platform still occupied, or the player came down late) is
    **delayed** and still drives in, instead of being placed at the platform;
  * the replaced consist is no longer deleted: it keeps running on its own simulation (`leaving`,
    with its own model in world.ts) until it is out of sight of the camera;
  * a short-working train vacates its platform and is dropped only out of sight; at the end of the
    course it stays (there is no later service).
* `src/scene/traffic-plan.ts` + `traffic.ts`: opposite traffic is judged from the camera
  (`eyeDistance`) on the service clock; up to 4 low-detail models, each kept by its train while in
  sight; terminated trains stand at the terminus and draw forward into the track beyond only when
  the next train needs the platform; a viewer in a station box sees every opposite car at least
  partly inside that box.
* `world.ts`: on an open-air platform the track is laid out to where trains are staged and leave
  (3 sections a frame, nearest first), so they do not float beyond the old 240 m window.

Measured with the same harness (`tests/platform-visibility.test.mjs` scenarios, 30 min): runs are
delayed only after a blocked start: G09 the first run after alighting by 40–51 s, then 0; J03 0;
G01 (from ahead) 32 and 11 s, then 0; 中野 T01 at 08:10 rush 18–93 s (from ahead the previous
train must be 1.5 km away first).

### Limits

* The sight limit is a distance, not a rendered check. A train beyond 1500 m by day is ~5 % visible.
* A terminated opposite train drawn forward past an open-air origin terminus leaves at the end of
  the modelled track (~400 m past the platform), which can be in sight.
* Tube lines: an opposite car is still hidden once wholly past the platform's end wall; through the
  wall's opposite-track opening that can be seen at a shallow angle. The opposite bore is not built.
* Trains coming in from ahead at an origin terminus run with the cab they arrived with; the head
  and tail lights are not swapped.
* Stations are still streamed 290 m behind / 680 m ahead and trackside scenery is not extended: a
  train staged 1.7 km out passes where an unbuilt station would be.
* A leaving consist that a following one catches up with (only after a time skip) is removed.

## B. Platform furniture collision

`Walker` (`src/station-access/walker.ts`) has `solids`, the drawn plan footprints of the floor-
standing fittings that the station records (`StationFurniture.solids`: columns with their pole
sign and extinguisher, benches, vending machines, map stands, sign stands, the car stop marker and
the end posts). `RailWorld.walkPlatform` hands it the walker's own station's list every step.

Rules: on the platform floor only (upstairs, the concourse keeps its own machine lane rule); body
radius 0.25 m (`BODY_RADIUS`), each footprint grown by it; a step that would enter one keeps
whichever axis stays clear (slides along it), never into the stair's side walls; a walker already
overlapping one may move until clear (no spawn point does). Walls, platform ends, the stair,
gates, passages and doors keep exactly their old clamps; nothing was loosened.

Tests (`tests/platform-collision.test.mjs`): on every one of the 2,228 platform faces the whole edge
where doors open is reachable from the foot of the stair with the 0.25 m body; on 10 sampled
platforms a real `Walker` walks door → stair → climbs → back to each of 5 doors and can board;
fittings are approached from all four sides and never entered or passed; fare gates still need a
tap. Guided walks (Shibuya, Kanda, complexes, Toranomon, Azabudai, Kamata, street) move along a
fixed line and already have their scenery cut out of the way (walk-clearance.ts), so they get no
free-movement collision; lift and escalator sessions keep their own clamps.

Not covered: furniture of the concourse/exit scene and ticket machines beyond the existing lane rule;
heights (anything overhead is ignored; nothing in the walking volume is undeclared, per the audit).
