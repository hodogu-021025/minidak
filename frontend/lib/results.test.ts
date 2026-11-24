import { describe, expect, it } from 'vitest'

import type { HospitalRow } from './api'
import {
  areaName,
  filterByType,
  hospitalHref,
  hospitalTypeGroups,
  resultDescription,
  resultTitle,
  summaryLine,
} from './results'
import { findDistrict, findVaccine } from './slugs'

function hospital(id: number, cl_cd: string, cl_name: string): HospitalRow {
  return {
    id,
    name: `병원${id}`,
    cl_cd,
    cl_name,
    sggu_cd: '110001',
    sggu_name: '강남구',
    min_price: 200000 + id,
    max_price: 200000 + id,
    total_min_price: 400000 + 2 * id,
    total_max_price: 400000 + 2 * id,
    effective_from: '2026-09-03',
    has_homepage: false,
    has_phone: false,
    has_location: false,
  }
}

const shingrix = findVaccine('shingrix')!
const gangnam = findDistrict('gangnam')!
const FETCHED = '2026-11-16T15:52:00+09:00'

describe('종별 묶음', () => {
  const hospitals = [
    hospital(1, '21', '병원'),
    hospital(2, '01', '상급종합'),
    hospital(3, '21', '병원'),
    hospital(4, '92', '한방병원'),
  ]

  it('목록에 있는 종별만 종별코드 순으로 세어 돌려준다', () => {
    expect(hospitalTypeGroups(hospitals)).toEqual([
      { cl_cd: '01', cl_name: '상급종합', count: 1 },
      { cl_cd: '21', cl_name: '병원', count: 2 },
      { cl_cd: '92', cl_name: '한방병원', count: 1 },
    ])
  })

  it('빈 목록이면 묶음도 없다', () => {
    expect(hospitalTypeGroups([])).toEqual([])
  })

  it('종별로 거르면 순서는 그대로 두고 해당 병원만 남긴다', () => {
    expect(filterByType(hospitals, '21').map((h) => h.id)).toEqual([1, 3])
    expect(filterByType(hospitals, null).map((h) => h.id)).toEqual([1, 2, 3, 4])
    expect(filterByType(hospitals, '11')).toEqual([])
  })

  it('거른 결과는 원래 목록을 바꾸지 않는 새 배열이다', () => {
    const all = filterByType(hospitals, null)
    expect(all).not.toBe(hospitals)
    expect(hospitals).toHaveLength(4)
  })
})

describe('주소와 문구', () => {
  it('구가 없으면 서울', () => {
    expect(areaName(gangnam)).toBe('강남구')
    expect(areaName()).toBe('서울')
  })

  it('병원 상세 주소에 보던 백신과 구를 꼬리표로 붙인다', () => {
    expect(hospitalHref(134, shingrix, gangnam)).toBe('/hospitals/134?item=shingrix&sggu=gangnam')
    expect(hospitalHref(134, shingrix)).toBe('/hospitals/134?item=shingrix')
  })

  it('페이지 제목에 지역, 백신, 기준 연월이 들어간다', () => {
    expect(resultTitle(shingrix, gangnam, FETCHED)).toBe('강남구 싱그릭스 가격 비교 (2026년 11월 기준)')
    expect(resultTitle(shingrix, undefined, FETCHED)).toBe('서울 싱그릭스 가격 비교 (2026년 11월 기준)')
    expect(resultTitle(shingrix, gangnam, null)).toBe('강남구 싱그릭스 가격 비교')
  })

  it('설명에 병원 수와 기준일이 들어가고, 0건이면 없다고 쓴다', () => {
    expect(resultDescription(shingrix, gangnam, 23, FETCHED)).toBe(
      '강남구 병원 23곳의 싱그릭스 예방접종 가격을 낮은 순으로 비교합니다. 건강보험심사평가원 공개 자료. 2026.11.16 기준.',
    )
    expect(resultDescription(shingrix, gangnam, 0, FETCHED)).toBe(
      '강남구에는 싱그릭스 예방접종 가격을 보고한 병원이 없습니다. 2026.11.16 기준.',
    )
    expect(resultDescription(shingrix, undefined, 0, null)).toBe('서울에는 싱그릭스 예방접종 가격을 보고한 병원이 없습니다.')
  })

  it('금지 표현을 쓰지 않는다', () => {
    const texts = [resultTitle(shingrix, gangnam, FETCHED), resultDescription(shingrix, gangnam, 23, FETCHED)]
    for (const text of texts) expect(text).not.toMatch(/추천|최고|베스트/)
  })
})

describe('가격 요약 한 줄', () => {
  const summary = { count: 23, min: 239950, median: 250000, max: 300000, total_min: 479900, total_median: 500000, total_max: 600000 }

  it('2회 백신은 1회 가격 범위와 가운데 가격을 쓴다', () => {
    expect(summaryLine(summary, 2)).toEqual({ range: '1회 239,950~300,000원', median: '250,000원' })
  })

  it('1회 백신은 1회를 붙이지 않는다', () => {
    expect(summaryLine({ ...summary, min: 140000, median: 180000, max: 190000 }, 1)).toEqual({
      range: '140,000~190,000원',
      median: '180,000원',
    })
  })

  it('모든 병원이 같은 가격이면 하나만 쓴다', () => {
    expect(summaryLine({ ...summary, count: 2, min: 127300, median: 127300, max: 127300 }, 1)).toEqual({
      range: '127,300원',
      median: null,
    })
  })

  it('가격이 없으면 null', () => {
    expect(summaryLine({ ...summary, count: 0, min: null, median: null, max: null }, 1)).toBeNull()
  })
})
