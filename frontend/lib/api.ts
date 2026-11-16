/**
 * 백엔드 조회 API 호출과 응답 타입. 서버(페이지 생성)에서만 쓴다.
 *
 * 캐시는 next.config.ts의 'prices' 프로필을 쓴다: 1시간마다 뒤에서 갱신하고, 방문이 없어도 7일까지는
 * 이전 결과를 바로 보여준다. 만료가 짧으면 방문이 드문 페이지가 백엔드 장애 때 오류 화면이 된다.
 *
 * 응답 형태는 backend/prices/serializers.py, views.py와 맞춰야 한다.
 */

import 'server-only'

import { cacheLife } from 'next/cache'

import { serverApiBaseUrl } from './config'

/** 백엔드가 이 시간 안에 응답하지 않으면 실패로 본다. */
export const REQUEST_TIMEOUT_MS = 10_000

export type Item = {
  code: string
  name: string
  category: string
  doses: number
}

/** 가격 공통 항목. 총 비용은 백엔드가 계산해서 준다. */
export type PriceAmount = {
  min_price: number
  max_price: number
  total_min_price: number
  total_max_price: number
  /** 'YYYY-MM-DD' */
  effective_from: string
}

/** 병원 수가 0이면 count 외의 값이 모두 null이다. */
export type Summary = {
  count: number
  min: number | null
  median: number | null
  max: number | null
  total_min: number | null
  total_median: number | null
  total_max: number | null
}

export type HospitalRow = PriceAmount & {
  id: number
  name: string
  cl_cd: string
  cl_name: string
  sggu_cd: string
  sggu_name: string
  has_homepage: boolean
  has_phone: boolean
  has_location: boolean
}

export type PriceList = {
  item: Item
  summary: Summary
  /** 그 백신 전체의 마지막 수집 시각(ISO). 백신 데이터가 하나도 없을 때만 null. */
  fetched_at: string | null
  hospitals: HospitalRow[]
}

export type DistrictCount = {
  sggu_cd: string
  sggu_name: string
  count: number
}

export type DistrictList = {
  item: Item
  districts: DistrictCount[]
}

export type HospitalItemPrice = PriceAmount & {
  item: Item
  fetched_at: string
}

/** 빈 값은 null로 온다. 프론트는 null이면 해당 버튼을 숨긴다. */
export type HospitalDetail = {
  id: number
  name: string
  cl_cd: string
  cl_name: string
  sido_name: string
  sggu_cd: string
  sggu_name: string
  address: string | null
  phone: string | null
  homepage: string | null
  lat: number | null
  lng: number | null
  prices: HospitalItemPrice[]
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

type Params = Record<string, string | undefined>

/**
 * GET 요청을 보내고 JSON을 돌려준다. 404면 null, 그 밖의 실패는 ApiError를 던진다.
 * 캐시는 호출하는 쪽 함수가 정한다.
 */
export async function apiGet<T>(path: string, params: Params = {}): Promise<T | null> {
  const url = new URL(`${serverApiBaseUrl()}${path}`)
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) url.searchParams.set(key, value)
  }

  let response: Response
  try {
    response = await fetch(url, {
      headers: { Accept: 'application/json' },
      // 시간 제한이 없으면 백엔드가 멈췄을 때 빌드가 엉뚱한 "캐시 시간 초과" 오류로 실패한다.
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
  } catch (error) {
    if (error instanceof Error && error.name === 'TimeoutError') {
      throw new ApiError(`백엔드 응답 없음 (${REQUEST_TIMEOUT_MS / 1000}초): ${url.pathname}`)
    }
    throw new ApiError(`백엔드에 연결할 수 없음: ${url.pathname} (${(error as Error).message})`)
  }

  if (response.status === 404) return null
  if (!response.ok) {
    throw new ApiError(`백엔드 응답 오류: ${url.pathname} HTTP ${response.status}`, response.status)
  }
  return (await response.json()) as T
}

/**
 * 404가 오면 안 되는 호출에 쓴다.
 *
 * 대응표(slugs.ts)에 있는 백신은 백엔드에 반드시 있어야 한다. 404를 "없음"으로 넘기면
 * 백엔드 주소를 잘못 설정했을 때 모든 페이지가 조용히 404가 되면서 빌드는 성공한다.
 * 백엔드에서 백신을 비활성으로 바꿨다면 대응표에서도 빼야 한다.
 */
function required<T>(value: T | null, what: string): T {
  if (value === null) {
    throw new ApiError(`${what}: 백엔드가 404를 돌려줌 (API_BASE_URL 설정이나 대응표를 확인)`, 404)
  }
  return value
}

export async function getItems(): Promise<Item[]> {
  'use cache'
  cacheLife('prices')
  return required(await apiGet<Item[]>('/api/items/'), '백신 목록')
}

export async function getDistricts(itemCode: string): Promise<DistrictList> {
  'use cache'
  cacheLife('prices')
  return required(await apiGet<DistrictList>('/api/districts/', { item: itemCode }), `구 목록(${itemCode})`)
}

/** 구 코드를 빼면 전체. */
export async function getPrices(itemCode: string, sgguCode?: string): Promise<PriceList> {
  'use cache'
  cacheLife('prices')
  return required(
    await apiGet<PriceList>('/api/prices/', { item: itemCode, sggu: sgguCode }),
    `가격 목록(${itemCode})`,
  )
}

/** 없는 병원이면 null. 없는 병원은 정상적으로 있을 수 있어서 오류로 보지 않는다. */
export async function getHospital(id: number): Promise<HospitalDetail | null> {
  'use cache'
  cacheLife('prices')
  return apiGet<HospitalDetail>(`/api/hospitals/${id}/`)
}
