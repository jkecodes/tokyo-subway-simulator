/** Two different "next station" answers, kept apart on purpose (docs/next-stop-signs.md).
 *
 * 駅名標 (the station name board): the physically adjacent platforms on this route, in the
 * direction of travel, whichever of them the next train calls at. Real JR, Metro and Toei boards
 * work this way: 大崎's 湘南新宿ライン board names 西大井 although the 快速 passes it.
 *
 * Per train (departure board, in-car LCD, PA, HUD, boarding dialogs): the next platform this
 * train calls at. Those all read Simulation.calls/target, which come from the same stop list
 * the simulated train actually berths at. */
export function nameBoardNeighbours<T>(stations:readonly T[],index:number):{next?:T;prev?:T}{
  return {next:stations[index+1],prev:stations[index-1]}
}
