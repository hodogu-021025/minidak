import { describe, expect, it } from 'vitest'

import { countUniqueHospitals, districtOptions, latestFetchedAt, pickScrollBy, vaccineOption } from './picker'
import { DISTRICTS, findVaccine } from './slugs'

describe('구 목록', () => {
  const counts = [
    { sggu_cd: '110021', sggu_name: '서초구', count: 11 },
    { sggu_cd: '110001', sggu_name: '강남구', count: 23 },
  ]

  it('25개 구를 대응표 순서대로 돌려주고 병원 수를 붙인다', () => {
    const options = districtOptions(counts)
    expect(options.map((o) => o.district)).toEqual(DISTRICTS)
    expect(options.find((o) => o.district.slug === 'gangnam')?.count).toBe(23)
    expect(options.find((o) => o.district.slug === 'seocho')?.count).toBe(11)
  })

  it('백엔드 응답에 없는 구는 0곳이다', () => {
    const options = districtOptions(counts)
    expect(options.find((o) => o.district.slug === 'jung')?.count).toBe(0)
    expect(options.filter((o) => o.count > 0)).toHaveLength(2)
    expect(districtOptions([]).every((o) => o.count === 0)).toBe(true)
  })

  it('대응표에 없는 코드는 버린다', () => {
    const options = districtOptions([...counts, { sggu_cd: '410001', sggu_name: '분당구', count: 5 }])
    expect(options).toHaveLength(25)
    expect(options.reduce((sum, o) => sum + o.count, 0)).toBe(34)
  })
})

describe('백신 선택 칸', () => {
  const list = {
    item: { code: '3Z5200303', name: '싱그릭스주', category: '대상포진', doses: 2 },
    districts: [
      { sggu_cd: '110001', sggu_name: '강남구', count: 23 },
      { sggu_cd: '110021', sggu_name: '서초구', count: 11 },
    ],
  }

  it('이름은 대응표에서, 접종 횟수는 백엔드 응답에서 가져온다', () => {
    const option = vaccineOption(findVaccine('shingrix')!, list)
    expect(option).toMatchObject({ slug: 'shingrix', label: '싱그릭스', doses: 2 })
    expect(option.districts).toHaveLength(25)
  })
})

describe('병원 수', () => {
  it('여러 백신에 걸친 병원을 한 번만 센다', () => {
    expect(countUniqueHospitals([[{ id: 1 }, { id: 2 }], [{ id: 2 }, { id: 3 }], [{ id: 1 }]])).toBe(3)
  })

  it('목록이 없으면 0이다', () => {
    expect(countUniqueHospitals([])).toBe(0)
    expect(countUniqueHospitals([[], []])).toBe(0)
  })
})

describe('기준 시각', () => {
  it('가장 늦은 시각을 돌려준다', () => {
    expect(
      latestFetchedAt(['2026-11-16T15:52:00+09:00', '2026-11-17T09:00:00+09:00', '2026-11-16T23:00:00+09:00']),
    ).toBe('2026-11-17T09:00:00+09:00')
  })

  it('시간대 표기가 달라도 실제 시각으로 비교한다', () => {
    // 앞의 값은 한국 시각 17일 08:00, 뒤의 값은 17일 07:00이다. 글자 순서로 비교하면 뒤의 값이 뽑힌다.
    expect(latestFetchedAt(['2026-11-16T23:00:00Z', '2026-11-17T07:00:00+09:00'])).toBe('2026-11-16T23:00:00Z')
  })

  it('null은 건너뛰고, 값이 하나도 없으면 null이다', () => {
    expect(latestFetchedAt([null, '2026-11-16T15:52:00+09:00', null])).toBe('2026-11-16T15:52:00+09:00')
    expect(latestFetchedAt([null, null])).toBeNull()
    expect(latestFetchedAt([])).toBeNull()
  })
})

describe('백신을 고른 뒤 내리기', () => {
  it('구 목록의 첫 줄이 이미 보이면 내리지 않는다', () => {
    expect(pickScrollBy({ choicesBottom: 300, listTop: 600, viewportHeight: 844 })).toBeNull()
    expect(pickScrollBy({ choicesBottom: 300, listTop: 780, viewportHeight: 844 })).toBeNull()
  })

  it('구 목록이 화면 아래에 있으면 백신 칸 아래쪽이 조금 남도록 내린다', () => {
    expect(pickScrollBy({ choicesBottom: 520, listTop: 900, viewportHeight: 844 })).toBe(520 - 48)
  })

  it('첫 줄이 반만 보여도 내린다', () => {
    expect(pickScrollBy({ choicesBottom: 520, listTop: 800, viewportHeight: 844 })).toBe(472)
  })

  it('백신 칸 아래쪽을 남기면 구 목록이 가려질 때는 첫 줄이 보일 만큼 더 내린다', () => {
    // 큰 글자: 백신 칸 끝에서 구 목록까지가 화면보다 길다.
    expect(pickScrollBy({ choicesBottom: 500, listTop: 1400, viewportHeight: 640 })).toBe(1400 + 64 - 640)
  })

  it('백신 칸이 이미 화면 위로 지나갔어도 구 목록이 가려져 있으면 그만큼만 내린다', () => {
    expect(pickScrollBy({ choicesBottom: 30, listTop: 900, viewportHeight: 844 })).toBe(900 + 64 - 844)
  })

  it('위로는 올리지 않는다', () => {
    expect(pickScrollBy({ choicesBottom: -200, listTop: 700, viewportHeight: 844 })).toBeNull()
  })
})
