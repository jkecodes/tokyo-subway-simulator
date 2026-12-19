# Ticketing in the passenger simulation

This is a game wallet, not a payment interface. On a fresh page the player has ¥5,000 in virtual cash and ¥1,000 on a virtual IC card. Balances and tickets stay with the current browser tab while changing routes. Reloading the page resets them. Selecting a new ride from the map represents an already-admitted passenger. Walking between existing transfer scenes is not a new ride and must preserve the fare state.

## Try it

1. Choose **Ginza / 銀座**, take the Ginza Line toward Asakusa in **Ride** mode. Walk off at an open door and follow the stairs to the concourse. Tap at the reader, then physically walk through. The first scenario ride is prepaid.
2. On the unpaid side, approach the turquoise machine on the left wall (~2.45 simulated metres past the reader). Press **T** or use the ticket-machine button. Ordinary tickets list only stops reachable in this direction on the simulated line. Prices are explicitly **game fares** based on modeled distance; not official fares, commercial distance, discounts, platform charges or real ticket rules.
3. Select a destination and confirm a ticket, or move virtual cash to IC in the supported increments. Close the terminal and return to the gate. With one eligible paper ticket, it is offered first; choose IC instead to keep the ticket. Multiple eligible paper tickets require an explicit selection. The scanner only arms the gate. Travel entitlement changes **when crossing**. An invalid destination or insufficient balance keeps the player on the current side. An IC shortfall at exit can be transferred from remaining game cash using the adjustment control.
4. A paper ticket can be cancelled by leaving back through its origin. When redeemed at destination, it cannot be reused, exchanged or refunded. IC is charged at exit, not twice on repeated taps. Same-station cancellation has no charge in this simulation.
5. At **JR Tokyo** (e.g. the Chuo Rapid platform), the modeled public concourse offers an ordinary machine, green reserved-seat machine and separately staffed ticket counter. At the counter, unused same-operator tickets can be exchanged (cash difference) or refunded; there are no real fees. The reserved terminal does **not sell** a Shinkansen or another service without a playable, assigned inventory. Service capabilities and walking placements are representative, not real JR or Metro machine coordinates or complete station interiors.

![Purchase completed at the actual Ginza concourse terminal, after virtual IC top-up.](ginza-ticket-sale.webp)

### Seats and scope

The booking model verifies the train instance, line, current travel segment, vacancy, car/seat ID, active admission, and free vs reserved product. Taking a different assigned seat, using someone else's reserved place, or shifting/carrying a seat into another car is not allowed. Nobody is attached to a seat permanently: a player can stand or walk. Ordinary commuter benches do not require a numbered reservation. The current single-player scene has no NPC seat allocation. JR commuter Green Car treatment is **not** a Shinkansen reservation; an authentic Green supplement is not yet simulated. The existing S-TRAIN, TH-LINER and Chiyoda limited-express stopping patterns use proxy stock without verified seat maps; they cannot sell or claim numbered seats. There is currently no playable Shinkansen train. Assigned/free scheduled products are verified with **synthetic fixtures only**, not misrepresented as available real trips. Working ticket-machine locations in this branch are Ginza (ordinary) and JR Tokyo (all three), not every Japanese station.

### Evidence and verification

- [Tokyo Metro: Ginza station and ticket-machine facilities](https://www.tokyometro.jp/station/ginza/index.html)
- [JR East: Tokyo station's ticket counters and designated-seat machines](https://www.jreast.co.jp/estation/station/info.aspx?stationcd=1039); [JR station floor maps](https://www.jreast.co.jp/e/stations/e1039.html).
- `npm test` and `npm run build`. Core tests: `tests/fare-ledger.test.mjs`; UI cases: `tests/ticket-machine-ui.test.mjs`. Browser: `npm run dev` followed by `node scripts/passenger/walk-browser.mjs --ticket-machine` (set `CHROME` and `PORT` if needed).
- The Ginza entry point is the production station picker and game world, not the stand-alone [UI preview](../ticket-machine-ui.md). Browser fixture fixes frame cadence while delivering keyboard/pointer input; production game state is inspected, not teleported or granted a ticket by the fixture. Our software-Chromium run used low draw radius and reduced-resolution inherited scenery textures, not a hardware-GPU visual sign-off.
