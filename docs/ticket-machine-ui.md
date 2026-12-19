# Ticket desk interaction (original UI and models)

Development preview: run `npm run dev`, then open **/preview/ticket-machine/**.
In the preview only, prices, seat inventory and wallet are illustrative, no transactions are issued, and no facility placement is implied. The demo obtains the local and limited-express calls from the simulator's Chiyoda Line departure catalog at Kita-senju. No Shinkansen service is invented. This isolated module is not a completed station ticketing implementation.

| 3D facility | Interactive functions |
| --- | --- |
| Local ticket kiosk | Buy ordinary fare, select IC top-up amount, review resulting IC balance. |
| Green reserved-seat machine | Select an available bullet/limited-express service, class and seat when supported. Greyed-out occupied seats cannot be selected. A free-seat product does not assign a seat. |
| Staffed service window (みどりの窓口) | Staff model behind a counter, customer terminal, change/refund eligible tickets, assist with purchases. It is not another automatic vending machine. |

The three purpose-built meshes, bitmap screens and all artwork are original. [JR East's published ticket-machine operations overview](https://www.jreast.co.jp/press/2025/20250703_ho04.pdf) informed functional categories, not exact screen appearance or availability at specific stations/operators. No photographs, operator logos, payment providers, network ticket sales, or tracking.

## Integration

`createTicketMachineView(kind, adapter, locale)` from `src/ticket-machine/controls.ts` returns `group`, `screen`, `mount`, `unmount`, `activateUV`, `refresh`, `setLocale`, and `dispose`.
Place the group with its floor at local Y=0 and its front facing +Z. Use the simulator's **nearest visible/interactable hit and proximity** before passing a screen UV to `activateUV(u,v)`. Do not raycast through station walls. Mount the optional keyboard/touch UI in an existing dialog, release pointer lock, and have the host manage dialog focus and close/return to play. Unmount when the player leaves; refresh when inventory changes, and dispose when unloading the scene. Japanese, Traditional Chinese and English can switch without changing a selection.

`TicketAdapter` is simulation-only. Bind it to the current station, actual facility and fare side. The domain is responsible for playable service inventory, car/seat metadata, change/refund policy, player wallet, fare and gate/seat entitlement. The frontend does not mint tickets, assign a different seat, or assume an express, Shinkansen or free-seat car exists. It revalidates the selected offer and seat before dispatch but the adapter **must** validate the transaction atomically; only a success result is shown as completed. All displayed prices are virtual, not current real-world fare quotes.

## Reproduce

- `npm test`: seven dedicated presenter tests cover inventory/machine filters, duplicate-submit prevention, recharge, specified seat vs unreserved, change/refund, and adapter rejection.
- `npm run build`: production simulator and worker build (the independent Vite demo is intentionally dev-only).
- `TICKET_TEST_URL=http://127.0.0.1:5287 node scripts/test-ticket-machine-ui.mjs`: real Chromium + WebGL physical raycast click, keyboard input, Japanese/Traditional Chinese/English, occupied-seat disabling, paged seat choice, staffed change/refund and 390px mobile fit. Set `CHROME_BIN` for a system Chromium, `TICKET_ARTIFACT_DIR` for five screenshots. This tests presentation, not the separate runtime's actual purchase, boarding or seat enforcement.

![Four views of the actual interactive WebGL demo: Japanese local machine, Traditional Chinese top-up, reservation machine and English staffed counter.](ticket-machine-qa.webp)
