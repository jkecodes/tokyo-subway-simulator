import type { LcdInput, LcdLanguageIndex, LcdPhase, LcdSide, LcdStop } from './lcdTypes.ts'
import { hasStationNumber } from '../identity.ts';

/** Structural subset of upstream Platform. No runtime simulator dependency. */
interface LcdPlatform {
  readonly index: number
  readonly side: -1 | 1
  readonly stop: { readonly id?: string; readonly code: string; readonly name: string; readonly en: string }
}

/** Structural subset of upstream Simulation at public main 2de9b31. */
export interface LcdSimulationSnapshot {
  readonly phase: 'open' | 'closing' | 'closed' | 'driving' | 'stopped' | 'opening' | 'missed' | 'end'
  readonly elapsed: number
  readonly speed: number
  readonly remaining: number
  readonly current: LcdPlatform
  readonly target: LcdPlatform
  readonly final: LcdPlatform
  readonly passing: LcdPlatform | undefined
  readonly calls: readonly LcdPlatform[]
  /** Stops the service made before the player boarded (optional; older snapshots omit it). */
  readonly earlier?: readonly LcdPlatform[]
  readonly course: {
    readonly line: { readonly code: string; readonly color: string }
    readonly stations: readonly LcdPlatform[]
  }
}

export interface LcdSimulationOptions {
  /** 'auto' reproduces the reference four-language cycle; 'ja' and 'en' pin app language. */
  language?: 'auto' | 'ja' | 'en'
  languageIndex?: LcdLanguageIndex
  /** Wall-clock seconds since this display started; independent of speed and pause. */
  languageElapsedSeconds?: number
  displaySide?: LcdSide
  carNumber?: number
  simulatedClockSeconds?: number
  /** Optional known translations by ODPT ID or, when an ID is absent, by station code. */
  translatedNames?: Readonly<Record<string, { kana?: string; zh?: string }>>
  /** Optional verified ETA by ID/code; upstream doesn't expose per-stop countdowns. */
  remainingSeconds?: Readonly<Record<string, number>>
}

export const LCD_LANGUAGE_INTERVAL_SECONDS = 3.5
export function automaticLcdLanguage(elapsed: number): LcdLanguageIndex {
  const seconds = Number.isFinite(elapsed) ? Math.max(0, elapsed) : 0
  return (Math.floor(seconds / LCD_LANGUAGE_INTERVAL_SECONDS) % 4) as LcdLanguageIndex
}

function presentationPhase(sim: LcdSimulationSnapshot): LcdPhase {
  switch (sim.phase) {
    case 'open': return 'BOARDING'
    case 'closing': return 'DOORS_CLOSING'
    case 'stopped':
    case 'opening':
    case 'closed': return 'STOPPED'
    case 'end': return 'TERMINUS'
    case 'missed': return 'RUNNING'
    case 'driving':
      if (sim.passing) return 'PASSING'
      // Same distance/time threshold as upstream's approach announcement.
      // Do not signal arrival after overrunning the platform.
      return sim.remaining >= 0 && sim.speed > .5 && sim.remaining < Math.max(95, sim.speed * 14)
        ? 'APPROACHING' : 'RUNNING'
  }
}

export function simulationToLcd(
  sim: LcdSimulationSnapshot,
  options: LcdSimulationOptions = {},
): LcdInput {
  const phase = presentationPhase(sim)
  // The route starts where the service started, not where the player boarded: boarding one stop
  // before the terminus must still show the stations already run through, greyed as passed.
  const earlier = sim.earlier ?? []
  const called = new Set([...earlier, ...sim.calls].map(p => p.index))
  const first = earlier[0]?.index ?? sim.calls[0]?.index ?? sim.current.index
  // Course.stations is ordered in travel direction. Preserve intermediate non-calls for the map;
  // finding by Platform.index avoids assuming that itinerary indices start at course index zero.
  const route = sim.course.stations.filter(p => p.index >= first && p.index <= sim.final.index)
  const stops: LcdStop[] = route.map(p => {
    const id = p.stop.id || p.stop.code || `${sim.course.line.code}:${p.index}`
    const translated = options.translatedNames?.[id]
    const remaining = options.remainingSeconds?.[id]
    return {
      id,
      code: hasStationNumber(p.stop.code) ? p.stop.code : '',
      nameJa: p.stop.name,
      ...(p.stop.en ? { nameEn: p.stop.en } : {}),
      ...(translated?.kana ? { nameKana: translated.kana } : {}),
      ...(translated?.zh ? { nameZh: translated.zh } : {}),
      skipped: !called.has(p.index),
      ...(typeof remaining === 'number' && Number.isFinite(remaining) && remaining >= 0
        ? { remainingSeconds: remaining } : {}),
    }
  })
  const current = phase === 'PASSING' ? sim.passing ?? sim.current : sim.current
  const currentStopIndex = route.findIndex(p => p.index === current.index)
  const nextStopIndex = route.findIndex(p => p.index === sim.target.index)
  const doorPlatform = phase === 'APPROACHING' ? sim.target
    : phase === 'STOPPED' || phase === 'BOARDING' || phase === 'DOORS_CLOSING' || phase === 'TERMINUS'
      ? sim.current : undefined
  return {
    stops, currentStopIndex, nextStopIndex, phase,
    activeDoorSide: doorPlatform?.side === -1 ? 'left' : doorPlatform?.side === 1 ? 'right' : null,
    languageIndex: options.languageIndex ?? (options.language === 'en' ? 2
      : options.language === 'ja' ? 0 : automaticLcdLanguage(options.languageElapsedSeconds ?? sim.elapsed)),
    lineColor: sim.course.line.color,
    lineCode: sim.course.line.code,
    ...(options.simulatedClockSeconds !== undefined ? { simulatedClockSeconds: options.simulatedClockSeconds } : {}),
    ...(options.displaySide !== undefined ? { displaySide: options.displaySide } : {}),
    ...(options.carNumber !== undefined ? { carNumber: options.carNumber } : {}),
  }
}
