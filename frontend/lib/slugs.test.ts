import { describe, expect, it } from 'vitest'

import {
  DISTRICTS,
  DISTRICT_PICKER_SEGMENT,
  VACCINES,
  districtByCode,
  districtPickerPath,
  findDistrict,
  findVaccine,
  resultPath,
  vaccineByCode,
} from './slugs'

describe('대응표', () => {
  it('백신 3종과 서울 25개 구가 있다', () => {
    expect(VACCINES).toHaveLength(3)
    expect(DISTRICTS).toHaveLength(25)
  })

  it('주소 이름과 코드가 겹치지 않는다', () => {
    for (const list of [VACCINES, DISTRICTS]) {
      expect(new Set(list.map((x) => x.slug)).size).toBe(list.length)
      expect(new Set(list.map((x) => x.code)).size).toBe(list.length)
    }
    expect(new Set(DISTRICTS.map((d) => d.name)).size).toBe(DISTRICTS.length)
  })

  it('주소 이름은 영문 소문자만, 구 코드는 서울(11) 6자리 숫자만 쓴다', () => {
    for (const x of [...VACCINES, ...DISTRICTS]) expect(x.slug).toMatch(/^[a-z]+$/)
    for (const d of DISTRICTS) {
      expect(d.code).toMatch(/^11[0-9]{4}$/)
      expect(d.name).toMatch(/구$/)
    }
  })

  it('백신과 구는 가나다순이다', () => {
    for (const names of [VACCINES.map((v) => v.label), DISTRICTS.map((d) => d.name)]) {
      expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'ko')))
    }
  })

  it('백신과 구가 결과 주소를 만들 때 서로 겹치지 않는다', () => {
    const vaccineSlugs = new Set(VACCINES.map((v) => v.slug))
    for (const d of DISTRICTS) expect(vaccineSlugs.has(d.slug)).toBe(false)
  })
})

describe('찾기', () => {
  it('주소 이름과 코드로 찾는다', () => {
    expect(findVaccine('shingrix')?.code).toBe('3Z5200303')
    expect(vaccineByCode('3Z5200303')?.slug).toBe('shingrix')
    expect(findDistrict('gangnam')?.code).toBe('110001')
    expect(districtByCode('110021')?.name).toBe('서초구')
  })

  it('없으면 undefined를 돌려준다', () => {
    expect(findVaccine('unknown')).toBeUndefined()
    expect(findDistrict('bundang')).toBeUndefined()
    expect(findVaccine('Shingrix')).toBeUndefined()
    expect(vaccineByCode('NOPE')).toBeUndefined()
    expect(districtByCode('410001')).toBeUndefined()
  })
})

describe('결과 주소', () => {
  it('구가 있으면 구별, 없으면 서울 전체', () => {
    const vaccine = findVaccine('shingrix')!
    expect(resultPath(vaccine, findDistrict('gangnam'))).toBe('/shingrix/gangnam')
    expect(resultPath(vaccine)).toBe('/shingrix')
    expect(districtPickerPath(vaccine)).toBe('/shingrix/districts')
  })
})

describe('다른 주소와 겹침', () => {
  it('백신 주소 이름이 app 폴더의 고정 주소와 겹치지 않는다', async () => {
    // Next.js는 고정 주소(/hospitals 등)를 백신 주소(/[vaccine])보다 먼저 처리한다.
    // 겹치면 그 백신의 결과 페이지에 들어갈 수 없다. app 폴더를 직접 읽어서 새 주소가 생겨도 검사된다.
    const { readdirSync } = await import('node:fs')
    const { fileURLToPath } = await import('node:url')
    const appDir = fileURLToPath(new URL('../app', import.meta.url))
    const reserved = readdirSync(appDir)
      .filter((name) => !name.startsWith('[') && !name.startsWith('('))
      .map((name) => name.replace(/\.[^.]+$/, ''))
    reserved.push('api', '_next')

    for (const vaccine of VACCINES) expect(reserved).not.toContain(vaccine.slug)
  })
})

describe('구 고르기 주소', () => {
  it('구 이름과 겹치지 않는다', () => {
    expect(DISTRICTS.map((district) => district.slug)).not.toContain(DISTRICT_PICKER_SEGMENT)
  })
})
