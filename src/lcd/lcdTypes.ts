export type LcdLanguageIndex = 0 | 1 | 2 | 3
export type LcdSide = 'left' | 'right'
export type LcdDoorSide = LcdSide | 'both' | null
export type LcdPhase =
  | 'RUNNING' | 'APPROACHING' | 'STOPPED' | 'BOARDING'
  | 'DOORS_CLOSING' | 'TERMINUS' | 'PASSING'

export interface LcdStop {
  id: string
  code?: string
  nameJa: string
  nameEn?: string
  nameKana?: string
  nameZh?: string
  skipped?: boolean
  remainingSeconds?: number
}

export interface LcdInput {
  stops: readonly LcdStop[]
  currentStopIndex: number
  nextStopIndex: number
  phase: LcdPhase
  activeDoorSide: LcdDoorSide
  /** Japanese kanji, Japanese kana, English, Traditional Chinese, respectively. */
  languageIndex: LcdLanguageIndex
  lineColor: string
  lineCode: string
  simulatedClockSeconds?: number
  carNumber?: number
  /** Side of the screen in the direction of travel. */
  displaySide?: LcdSide
}
