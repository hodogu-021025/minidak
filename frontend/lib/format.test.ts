import { describe, expect, it } from 'vitest'

import {
  dosePriceLines,
  formatDay,
  formatDosePrice,
  formatFetchedDate,
  formatFetchedMonth,
  formatWon,
  formatWonRange,
} from './format'

describe('가격', () => {
  it('천 단위 쉼표와 원을 붙인다', () => {
    expect(formatWon(250000)).toBe('250,000원')
    expect(formatWon(73700)).toBe('73,700원')
    expect(formatWon(0)).toBe('0원')
  })

  it('최소가와 최대가가 다르면 범위로 쓴다', () => {
    expect(formatWonRange(200000, 200000)).toBe('200,000원')
    expect(formatWonRange(200000, 250000)).toBe('200,000~250,000원')
  })
})

describe('접종 횟수를 반영한 가격', () => {
  const single = { min_price: 150000, max_price: 150000, total_min_price: 150000, total_max_price: 150000 }
  const double = { min_price: 250000, max_price: 250000, total_min_price: 500000, total_max_price: 500000 }
  const doubleRange = { min_price: 200000, max_price: 250000, total_min_price: 400000, total_max_price: 500000 }

  it('1회 접종 백신은 총 비용을 따로 쓰지 않는다', () => {
    expect(formatDosePrice(single, 1)).toBe('1회 접종 150,000원')
  })

  it('2회 접종 백신은 1회 가격과 총 비용을 함께 쓴다', () => {
    expect(formatDosePrice(double, 2)).toBe('1회 250,000원 · 2회 총 500,000원')
  })

  it('범위가 있으면 1회 가격과 총 비용 모두 범위로 쓴다', () => {
    expect(formatDosePrice(doubleRange, 2)).toBe('1회 200,000~250,000원 · 2회 총 400,000~500,000원')
  })

  it('두 줄로 나눠 쓸 때: 1회 접종은 총 비용 줄이 없다', () => {
    expect(dosePriceLines(single, 1)).toEqual({ perDose: '150,000원', total: null })
    expect(dosePriceLines(double, 2)).toEqual({ perDose: '250,000원', total: '2회 총 500,000원' })
    expect(dosePriceLines(doubleRange, 2)).toEqual({
      perDose: '200,000~250,000원',
      total: '2회 총 400,000~500,000원',
    })
  })

  it('총 비용은 직접 계산하지 않고 백엔드 값을 쓴다', () => {
    const fromBackend = { ...double, total_min_price: 499999, total_max_price: 499999 }
    expect(formatDosePrice(fromBackend, 2)).toContain('2회 총 499,999원')
  })
})

describe('날짜', () => {
  it('수집 시각을 한국 날짜로 쓴다', () => {
    expect(formatFetchedDate('2026-11-16T15:52:00+09:00')).toBe('2026.11.16')
  })

  it('UTC 시각도 한국 날짜 기준으로 바꾼다', () => {
    // UTC 11/16 16:00 = 한국 11/17 01:00
    expect(formatFetchedDate('2026-11-16T16:00:00Z')).toBe('2026.11.17')
  })

  it('페이지 제목용 연월', () => {
    expect(formatFetchedMonth('2026-11-16T15:52:00+09:00')).toBe('2026년 11월')
    expect(formatFetchedMonth('2026-03-01T09:00:00+09:00')).toBe('2026년 3월')
  })

  it('가격 적용 시작일은 시간대 영향 없이 그대로 쓴다', () => {
    expect(formatDay('2026-09-03')).toBe('2026.09.03')
  })

  it('형식이 틀린 적용 시작일은 오류', () => {
    expect(() => formatDay('2026/09/03')).toThrow()
  })
})
