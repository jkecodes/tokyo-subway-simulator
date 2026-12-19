# Musashi-Kosugi browser evidence

Ordinary station picker, ride, keyboard movement and physical fare readers in Chromium software WebGL. Reduced-resolution material QA variant; route geometry, doors, controls, fares and gates are production. Fixture controls time/frame stepping and reads state; it never sets player position, reader permits or fares. See the [source and model limits](../../stations/musashi-kosugi-access.md).

| Journey | Result | Screenshots |
| --- | --- | --- |
| JO → street | Pass | [JO-descending](JO-exit-JO-descending.webp), [JO-paid-gate](JO-exit-JO-paid-gate.webp), [JO-new-south-street](JO-exit-JO-new-south-street.webp) |
| JS → street | Pass | [JS-descending](JS-exit-JS-descending.webp), [JS-paid-gate](JS-exit-JS-paid-gate.webp), [JS-new-south-street](JS-exit-JS-new-south-street.webp) |
| JS → JN | Pass | [JS-descending](JS-JN-JS-descending.webp), [JS-JN-arrived](JS-JN-JS-JN-arrived.webp), [JS-JN-platform](JS-JN-JS-JN-platform.webp) |
| JS → TQ | Pass | [JS-descending](JS-TQ-JS-descending.webp), [JS-TQ-reader-0](JS-TQ-JS-TQ-reader-0.webp), [JS-TQ-reader-1](JS-TQ-JS-TQ-reader-1.webp), [JS-TQ-arrived](JS-TQ-JS-TQ-arrived.webp), [JS-TQ-platform](JS-TQ-JS-TQ-platform.webp) |

The gate screenshots for JS → TQ show separate reader planes. The fixture attempted to walk without tapping and checked that movement stopped at each reader; then it tapped physically and continued. The JR connection is schematic and no payment was charged. These tests end at street or hand-off to the new platform, not the next paid train journey.
