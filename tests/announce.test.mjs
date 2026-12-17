import test from 'node:test'
import assert from 'node:assert/strict'
import { announcementText } from '../src/announce.ts'

const info = {
  lineJa: '青山線', lineEn: 'Aoyama Line', nextJa: '京橋', nextEn: 'Kyobashi',
  destJa: '浅草', destEn: 'Asakusa', side: 1, last: false,
}

test('departure names the line, destination and next station in both languages', () => {
  const [ja, en] = announcementText('depart', info)
  assert.equal(ja.lang, 'ja-JP')
  assert.match(ja.text, /青山線.*浅草行き.*次は、京橋、京橋です/)
  assert.equal(en.lang, 'en-US')
  assert.match(en.text, /Aoyama Line train for Asakusa\. The next station is Kyobashi/)
})

test('approach announces the station and the side the doors open on', () => {
  const [ja, en] = announcementText('approach', info)
  assert.match(ja.text, /まもなく、京橋、京橋です。右側のドアが開きます/)
  assert.match(en.text, /arriving at Kyobashi\. The doors on the right side will open/)
  const left = announcementText('approach', { ...info, side: -1 })
  assert.match(left[0].text, /左側のドア/)
  assert.match(left[1].text, /left side/)
})

test('an unknown door side leaves the door sentence out', () => {
  const [ja, en] = announcementText('approach', { ...info, side: undefined })
  assert.doesNotMatch(ja.text, /ドアが開きます/)
  assert.doesNotMatch(en.text, /doors on the/)
})

test('terminus says the stop is the last one', () => {
  const [ja, en] = announcementText('terminus', { ...info, nextJa: '浅草', nextEn: 'Asakusa', last: true })
  assert.match(ja.text, /浅草、終点です/)
  assert.match(en.text, /This is Asakusa, the last stop/)
})
