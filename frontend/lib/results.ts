/** 결과 화면에서 쓰는 계산. 화면 부품과 떼어 두어 따로 테스트한다. */

import type { HospitalRow, Summary } from './api'
import { formatFetchedDate, formatFetchedMonth, formatWon, formatWonRange } from './format'
import type { District, Vaccine } from './slugs'

export type TypeGroup = {
  cl_cd: string
  cl_name: string
  count: number
}

/**
 * 종별 필터에 보여줄 묶음. 목록에 실제로 있는 종별만, 종별코드 순으로 돌려준다
 * (상급종합 01 → 종합병원 11 → 병원 21 → …).
 */
export function hospitalTypeGroups(hospitals: readonly HospitalRow[]): TypeGroup[] {
  const groups = new Map<string, TypeGroup>()
  for (const hospital of hospitals) {
    const group = groups.get(hospital.cl_cd)
    if (group) group.count += 1
    else groups.set(hospital.cl_cd, { cl_cd: hospital.cl_cd, cl_name: hospital.cl_name, count: 1 })
  }
  return [...groups.values()].sort((a, b) => a.cl_cd.localeCompare(b.cl_cd))
}

/** 종별로 목록만 거른다. null이면 전체. 순서(가격 낮은 순)는 백엔드가 준 그대로 둔다. */
export function filterByType<T extends HospitalRow>(hospitals: readonly T[], clCd: string | null): T[] {
  return clCd === null ? [...hospitals] : hospitals.filter((h) => h.cl_cd === clCd)
}

/** 화면에 쓰는 지역 이름. 구가 없으면 서울 전체. */
export function areaName(district?: District): string {
  return district ? district.name : '서울'
}

/**
 * 병원 상세 주소. 어떤 백신과 구를 보다가 눌렀는지를 꼬리표로 넘긴다.
 * 꼬리표는 병원 상세 화면이 브라우저에서만 읽는다.
 */
export function hospitalHref(hospitalId: number, vaccine: Vaccine, district?: District): string {
  const query = new URLSearchParams({ item: vaccine.slug })
  if (district) query.set('sggu', district.slug)
  return `/hospitals/${hospitalId}?${query}`
}

/** 페이지 제목. 예: '강남구 싱그릭스 가격 비교 (2026년 11월 기준)' */
export function resultTitle(vaccine: Vaccine, district: District | undefined, fetchedAt: string | null): string {
  const base = `${areaName(district)} ${vaccine.label} 가격 비교`
  return fetchedAt ? `${base} (${formatFetchedMonth(fetchedAt)} 기준)` : base
}

/** 검색 결과와 공유 미리보기에 쓰는 한 문장. */
export function resultDescription(
  vaccine: Vaccine,
  district: District | undefined,
  count: number,
  fetchedAt: string | null,
): string {
  const area = areaName(district)
  const date = fetchedAt ? ` ${formatFetchedDate(fetchedAt)} 기준.` : ''
  if (count === 0) {
    return `${area}에는 ${vaccine.label} 예방접종 가격을 보고한 병원이 없습니다.${date}`
  }
  return `${area} 병원 ${count}곳의 ${vaccine.label} 예방접종 가격을 낮은 순으로 비교합니다. 건강보험심사평가원 공개 자료.${date}`
}

/** 지역 전체 가격 요약. range는 크게, median은 그 뒤에 작게 쓴다. */
export type SummaryLine = {
  /** 예: '1회 239,950~300,000원'. 1회 백신은 '1회'를 붙이지 않는다. */
  range: string
  /** 가운데 가격. 예: '250,000원'. 모든 병원이 같은 가격이면 null. */
  median: string | null
}

/**
 * 지역 전체 가격을 한 줄로. 예: '1회 239,950~300,000원, 가운데 가격 250,000원'
 * 모든 병원이 같은 가격이면 그 가격 하나만 쓴다. 가장 낮은 곳은 목록 첫 줄에도 나오므로 요약은 한 줄이면 된다.
 * 가격이 없으면 null.
 */
export function summaryLine(summary: Summary, doses: number): SummaryLine | null {
  const { min, median, max } = summary
  if (min === null || median === null || max === null) return null
  const prefix = doses > 1 ? '1회 ' : ''
  if (min === max) return { range: `${prefix}${formatWon(min)}`, median: null }
  return { range: `${prefix}${formatWonRange(min, max)}`, median: formatWon(median) }
}
