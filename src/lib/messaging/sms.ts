// Shared (browser and server). Works out how many SMS parts a message needs.
const GSM_BASIC =
  "@£$¥èéùìòÇ\nØø\rÅåΔ_ΦΓΛΩΠΨΣΘΞÆæßÉ !\"#¤%&'()*+,-./0123456789:;<=>?¡ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÑÜ§¿abcdefghijklmnopqrstuvwxyzäöñüà"
const GSM_EXTENDED = '^{}\\[~]|€' // these count as two characters

export const MAX_SEGMENTS = 4

export interface SmsAnalysis {
  encoding: 'gsm' | 'unicode'
  segmentType: 'standard' | 'unicode'
  units: number
  perPart: number
  segments: number
}

export function analyseSms(text: string): SmsAnalysis {
  let units = 0
  let gsm = true
  for (const ch of text) {
    if (GSM_BASIC.includes(ch)) units += 1
    else if (GSM_EXTENDED.includes(ch)) units += 2
    else { gsm = false; break }
  }
  if (gsm) {
    const single = units <= 160
    return { encoding: 'gsm', segmentType: 'standard', units, perPart: single ? 160 : 153, segments: Math.max(1, single ? 1 : Math.ceil(units / 153)) }
  }
  const len = text.length // UCS-2 counts UTF-16 units
  const single = len <= 70
  return { encoding: 'unicode', segmentType: 'unicode', units: len, perPart: single ? 70 : 67, segments: Math.max(1, single ? 1 : Math.ceil(len / 67)) }
}
