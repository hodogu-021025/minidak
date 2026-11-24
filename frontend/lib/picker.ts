/** 백신과 구를 고르는 화면(홈, 결과 화면의 구 목록)에서 쓰는 계산. */

import type { DistrictCount, DistrictList, HospitalRow } from './api'
import { DISTRICTS, type District, type Vaccine } from './slugs'

/** 구 목록의 한 칸. 병원 수가 0이면 링크 대신 "자료 없음"으로 보여준다. */
export type DistrictOption = {
  district: District
  count: number
}

/** 홈의 백신 선택 칸 하나와, 그 백신을 골랐을 때 보여줄 구 목록. */
export type VaccineOption = {
  slug: string
  label: string
  doses: number
  districts: DistrictOption[]
}

/**
 * 대응표의 25개 구에 백엔드가 준 병원 수를 붙인다. 순서는 대응표(가나다순)를 따른다.
 * 백엔드는 가격이 있는 구만 돌려주므로 빠진 구는 0으로 채운다. 대응표에 없는 코드는 버린다.
 */
export function districtOptions(counts: readonly DistrictCount[]): DistrictOption[] {
  const byCode = new Map(counts.map((c) => [c.sggu_cd, c.count]))
  return DISTRICTS.map((district) => ({ district, count: byCode.get(district.code) ?? 0 }))
}

/** 홈의 백신 선택 칸 하나. 칸에는 이름과 접종 횟수만 적는다. */
export function vaccineOption(vaccine: Vaccine, list: DistrictList): VaccineOption {
  const districts = districtOptions(list.districts)
  return {
    slug: vaccine.slug,
    label: vaccine.label,
    doses: list.item.doses,
    districts,
  }
}

/** 여러 백신의 병원 목록에 걸쳐 병원을 중복 없이 센다. 한 병원이 백신 여러 개를 보고할 수 있다. */
export function countUniqueHospitals(lists: readonly (readonly Pick<HospitalRow, 'id'>[])[]): number {
  const ids = new Set<number>()
  for (const list of lists) for (const hospital of list) ids.add(hospital.id)
  return ids.size
}

/** 여러 수집 시각 중 가장 늦은 것. 하나도 없으면 null. */
export function latestFetchedAt(values: readonly (string | null)[]): string | null {
  let latest: string | null = null
  for (const value of values) {
    if (value !== null && (latest === null || Date.parse(value) > Date.parse(latest))) latest = value
  }
  return latest
}

/** 백신을 고른 직후 화면 위치. 값은 모두 CSS 픽셀이고, 위치는 화면 맨 위 기준(getBoundingClientRect). */
export type PickScrollLayout = {
  /** 백신 칸 묶음의 아래 끝. */
  choicesBottom: number
  /** 구 목록이 시작하는 위치. */
  listTop: number
  /** 화면 높이. */
  viewportHeight: number
}

/** 구 목록의 첫 줄이 보이는 것으로 칠 높이. 구 칸 하나(48px)에 여유를 더한 값. */
export const PICK_LIST_VISIBLE = 64
/** 내려간 뒤에도 화면 위쪽에 남겨 둘 백신 칸의 높이. 바로 위에서 백신을 골랐다는 것이 이어져 보이게 한다. */
export const PICK_CHOICES_PEEK = 48

/**
 * 백신을 고른 뒤 얼마나 내릴지. 내리지 않으면 null.
 * - 구 목록의 첫 줄이 이미 화면에 보이면 내리지 않는다.
 * - 내릴 때는 백신 칸 아래쪽이 화면 위에 조금 남게 한다. 고른 칸에서 구 목록까지가 한 화면에 이어진다.
 * - 그만큼 내려도 구 목록이 아직 가려지면(큰 글자, 가로로 눕힌 휴대폰) 첫 줄이 보일 만큼 더 내린다.
 * - 위로는 올리지 않는다.
 */
export function pickScrollBy({ choicesBottom, listTop, viewportHeight }: PickScrollLayout): number | null {
  const listHidden = listTop + PICK_LIST_VISIBLE - viewportHeight
  if (listHidden <= 0) return null
  return Math.round(Math.max(choicesBottom - PICK_CHOICES_PEEK, listHidden))
}
