import { describe, expect, it } from 'vitest'

import { VACCINES } from './slugs'
import { CHECKED_ON, COMMON_NOTES, COMMON_SOURCES, VACCINE_INFO, vaccineInfo } from './vaccineInfo'

describe('백신 정보', () => {
  it('화면에 나오는 백신마다 정보가 있다', () => {
    for (const vaccine of VACCINES) {
      const info = vaccineInfo(vaccine.slug)
      expect(info, vaccine.slug).toBeDefined()
      expect(info?.label).toBe(vaccine.label)
    }
    expect(VACCINE_INFO).toHaveLength(VACCINES.length)
  })

  it('다른 화면과 같은 순서(가나다순)다', () => {
    expect(VACCINE_INFO.map((info) => info.slug)).toEqual(VACCINES.map((vaccine) => vaccine.slug))
  })

  it('효과와 부작용, 맞으면 안 되는 경우를 모두 적었다', () => {
    for (const info of VACCINE_INFO) {
      expect(info.efficacy.length, info.slug).toBeGreaterThan(0)
      expect(info.sideEffects.length, info.slug).toBeGreaterThan(0)
      expect(info.notFor.length, info.slug).toBeGreaterThan(0)
      expect(info.efficacyHeadline, info.slug).not.toBe('')
      expect(info.sideEffectHeadline, info.slug).not.toBe('')
    }
  })

  it('출처는 모두 https 주소이고 백신마다 식약처 허가사항이다', () => {
    for (const info of VACCINE_INFO) {
      expect(info.source.url).toMatch(/^https:\/\/nedrug\.mfds\.go\.kr\//)
    }
    for (const source of COMMON_SOURCES) expect(source.url).toMatch(/^https:\/\//)
  })

  it('평가하거나 권하는 말을 쓰지 않는다', () => {
    const texts = VACCINE_INFO.flatMap((info) => [
      info.efficacyHeadline,
      info.sideEffectHeadline,
      ...info.efficacy,
      ...info.sideEffects,
      ...info.notes,
      ...COMMON_NOTES,
    ])
    for (const text of texts) expect(text).not.toMatch(/추천|최고|가장 좋|더 좋|우수/)
    // 학회의 권고는 누가 했는지 밝혀서만 쓴다.
    for (const note of COMMON_NOTES.filter((n) => n.includes('권고'))) expect(note).toMatch(/대한감염학회/)
  })

  it('확인한 날짜가 있다', () => {
    expect(CHECKED_ON).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })
})

describe('백신 정보와 주소 대응표', () => {
  it('접종 횟수가 접종 문구의 횟수와 같다', () => {
    for (const info of VACCINE_INFO) expect(info.schedule.startsWith(`${info.doses}회`), info.slug).toBe(true)
  })
})
