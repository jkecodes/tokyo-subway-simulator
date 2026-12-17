// In-car announcements, spoken with the browser's speech synthesis in Japanese and English.
// Text is built here as plain data so it can be tested without a browser.
export type AnnounceKind = 'depart' | 'approach' | 'terminus'
export interface AnnounceInfo {
  lineJa: string; lineEn: string
  nextJa: string; nextEn: string
  destJa: string; destEn: string
  /** Side of the train the doors open on, in the direction of travel. */
  side: -1 | 1 | undefined
  /** The next stop is the last one of this run. */
  last: boolean
}
export interface Line { lang: 'ja-JP' | 'en-US'; text: string }

export function announcementText(kind: AnnounceKind, i: AnnounceInfo): Line[] {
  const sideJa = i.side === -1 ? '左側' : i.side === 1 ? '右側' : ''
  const sideEn = i.side === -1 ? 'left' : i.side === 1 ? 'right' : ''
  switch (kind) {
    case 'depart':
      return [
        { lang: 'ja-JP', text: `この電車は、${i.lineJa}、${i.destJa}行きです。次は、${i.nextJa}、${i.nextJa}です。` },
        { lang: 'en-US', text: `This is the ${i.lineEn} train for ${i.destEn}. The next station is ${i.nextEn}.` },
      ]
    case 'approach':
      return [
        { lang: 'ja-JP', text: `まもなく、${i.nextJa}、${i.nextJa}です。${sideJa ? sideJa + 'のドアが開きます。' : ''}` },
        { lang: 'en-US', text: `We will soon be arriving at ${i.nextEn}.${sideEn ? ` The doors on the ${sideEn} side will open.` : ''}` },
      ]
    case 'terminus':
      return [
        { lang: 'ja-JP', text: `ご乗車ありがとうございました。${i.nextJa}、終点です。お忘れ物のないようご注意ください。` },
        { lang: 'en-US', text: `Thank you for riding. This is ${i.nextEn}, the last stop. Please take all your belongings with you.` },
      ]
  }
}

let voices: SpeechSynthesisVoice[] = []
function pickVoice(lang: string) {
  voices = speechSynthesis.getVoices()
  const base = lang.slice(0, 2)
  return voices.find(v => v.lang === lang) ?? voices.find(v => v.lang.startsWith(base))
}

export function stopAnnouncement() {
  if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel()
}

/** Speak each line in turn. Returns false when speech is unavailable or silenced. */
export function speak(lines: Line[], volume: number): boolean {
  if (typeof speechSynthesis === 'undefined' || typeof SpeechSynthesisUtterance === 'undefined' || volume <= 0) return false
  speechSynthesis.cancel()
  for (const line of lines) {
    const u = new SpeechSynthesisUtterance(line.text)
    u.lang = line.lang
    u.volume = Math.min(1, volume)
    u.rate = line.lang === 'ja-JP' ? .95 : .92
    const voice = pickVoice(line.lang)
    if (voice) u.voice = voice
    speechSynthesis.speak(u)
  }
  return true
}
