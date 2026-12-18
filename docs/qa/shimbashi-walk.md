# Shimbashi G08: left-side platform and stair walk (issue #4)

**Finding:** The player route is usable. The old keyboard fixture attempted to walk through the back of the enclosed staircase and did not check whether that move reached its waypoint. No gameplay collision, fare or door rules were changed.

| Revision | Old left-side keyboard path |
| --- | --- |
| `6aa8d33` | Passed. The original deeper reboarding placement made the fixed-duration second walk land in the side aisle. |
| `c8a24a8` | Reproduced `platform` instead of `paid-concourse`. |
| `a150cdc` | Same failure and coordinates as c8a24a8. |

The game now reboards near the sill instead of snapping the rider into the aisle. With the same key holds, the second exit ends at lateral coordinate −3.648 m. The stair is centered at −4.242 m, 1.64 m wide: the player is directly behind it. The test requested longitudinal coordinate 6248.200 m, but the collision correctly stopped them at 6256.902 m, 0.110 m behind the stair head. After turning around there, they were still on the platform, not upstairs.

The revised fixture walks along the unobstructed side of the staircase, past its foot, lines up, and enters from the proper end. It checks each waypoint to one 30 Hz movement step and requires the intermediate `platform-stairs` state. It retains the original strict fare, platform and landing assertions. Optional `--reboard-after-walk` takes the rider back to the original door bay and exercises the existing scheduled-service tests there: wrong side blocked, track edge solid, train approaching/doors opening not boardable, stopped train with doors open boardable.

From the repository root, start `npm run dev`, then run:

```sh
node scripts/passenger/walk-browser.mjs --left --reboard-after-walk
```

The test enters through the public station picker, sends actual keyboard events and advances the production game clock deterministically. These coordinates are simulator coordinates, not a survey of the real Shimbashi platform. Passing this fixture is not a real-time GPU performance measurement.

### Verified on the corrected fixture

Shimbashi passed both with the software-GPU fallback and with the game's original station shaders and textures at the standard low-quality preset. The genuine keyboard round trip passed both fare-gate directions, exit landing, return to the same door bay, track-edge rejection, closed/opening-door rejection, boarding the next open train (offline pattern P188), and departure aboard it. The renderer drew the production scene at sampled checkpoints rather than every simulated tick. No live train data or high-end frame-rate claim is made.

![Player walking upstairs at Shimbashi with production station materials](shimbashi-walk-stair.webp)
