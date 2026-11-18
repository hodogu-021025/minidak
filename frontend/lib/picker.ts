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
  /** 서울 전체에서 이 백신 가격을 보고한 병원 수. 구 목록의 병원 수를 더한 값과 같다. */
  hospitalCount: number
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

/**
 * 홈의 백신 선택 칸 하나. 병원 수는 구별 수를 더해서 구한다.
 * 가격 목록의 병원 수를 따로 쓰면 두 응답의 캐시가 갱신되는 때가 달라서,
 * 칸에 적힌 수와 그 아래 구 목록의 합이 잠깐 어긋날 수 있다.
 */
export function vaccineOption(vaccine: Vaccine, list: DistrictList): VaccineOption {
  const districts = districtOptions(list.districts)
  return {
    slug: vaccine.slug,
    label: vaccine.label,
    doses: list.item.doses,
    hospitalCount: districts.reduce((sum, option) => sum + option.count, 0),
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
