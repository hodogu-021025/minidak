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
import { VACCINES } from './slugs'

/** 백엔드가 이 시간 안에 응답하지 않으면 실패로 본다. */
export const REQUEST_TIMEOUT_MS = 10_000

/**
 * 연결 자체가 안 될 때 다시 시도하기 전에 기다리는 시간(ms). 이 횟수만큼 다시 시도한다.
 * 응답이 늦는 경우(시간 초과)와 오류 응답은 다시 시도하지 않는다.
 *
 * - 운영 중: 짧게 둔다. 미리 만들어 두지 않은 페이지(새로 생긴 병원)는 첫 방문자가 완성될 때까지
 *   기다리는데, 백엔드가 꺼져 있으면 이 시간을 다 기다린 뒤에야 오류 화면을 본다. 최대 약 6초.
 * - 빌드 중: 길게 둔다. 수백 페이지를 한꺼번에 만들면서 요청을 몰아 보내면, 대기열이 짧은 서버
 *   (특히 Django 개발 서버)가 그 순간 연결을 거절한다. 잠깐 뒤에는 받는다. 최대 약 30초.
 */
export const CONNECT_RETRY_DELAYS_MS: readonly number[] = [250, 750, 2000]
export const BUILD_CONNECT_RETRY_DELAYS_MS: readonly number[] = [250, 750, 2000, 4000, 8000]

/** next build 중인지. next build는 페이지를 만드는 작업 프로세스를 띄우기 전에 NEXT_PHASE를 정한다. */
export function isBuildPhase(phase = process.env.NEXT_PHASE): boolean {
  return phase === 'phase-production-build'
}

/** 지금 쓸 재시도 간격. */
export function connectRetryDelays(phase = process.env.NEXT_PHASE): readonly number[] {
  return isBuildPhase(phase) ? BUILD_CONNECT_RETRY_DELAYS_MS : CONNECT_RETRY_DELAYS_MS
}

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

/**
 * 한 프로세스가 백엔드에 동시에 보내는 요청 수의 상한.
 *
 * 상한이 없으면 백엔드가 요청마다 DB 연결을 열다가 PostgreSQL의 연결 한도(기본 100)를 넘겨 500을
 * 돌려주거나, 대기열이 짧은 개발 서버가 연결을 거절한다.
 *
 * - 운영 중: 3개.
 * - 빌드 중: 1개. 빌드는 작업 프로세스를 CPU 수만큼(이 PC는 12개) 띄워 한꺼번에 페이지를 만든다.
 *   Django 개발 서버는 새 연결이 동시에 12개를 넘으면 나머지를 거절한다(2026-11-18 측정: 24개에 12건 거절).
 *   프로세스당 3개면 36개가 나가서, 재시도도 다른 요청과 계속 겹쳐 빌드가 가끔 실패했다.
 */
export const MAX_CONCURRENT_REQUESTS = 3
export const BUILD_MAX_CONCURRENT_REQUESTS = 1

/** 지금 쓸 동시 요청 상한. */
export function maxConcurrentRequests(phase = process.env.NEXT_PHASE): number {
  return isBuildPhase(phase) ? BUILD_MAX_CONCURRENT_REQUESTS : MAX_CONCURRENT_REQUESTS
}

let activeRequests = 0
const waitingRequests: (() => void)[] = []

/** 동시에 maxConcurrentRequests()개까지만 실행한다. 넘치면 앞의 요청이 끝날 때까지 기다린다. */
async function withRequestSlot<T>(task: () => Promise<T>): Promise<T> {
  if (activeRequests >= maxConcurrentRequests()) {
    // 자리를 넘겨받을 때는 activeRequests가 이미 이 요청 몫으로 세어져 있다.
    await new Promise<void>((resolve) => waitingRequests.push(resolve))
  } else {
    activeRequests += 1
  }
  try {
    return await task()
  } finally {
    const next = waitingRequests.shift()
    if (next) next()
    else activeRequests -= 1
  }
}

type Params = Record<string, string | undefined>

/**
 * GET 요청을 보내고 JSON을 돌려준다. 404면 null, 그 밖의 실패는 ApiError를 던진다.
 * 연결이 안 되면 connectRetryDelays()에 따라 몇 번 다시 시도한다.
 * 캐시는 호출하는 쪽 함수가 정한다.
 */
export async function apiGet<T>(path: string, params: Params = {}): Promise<T | null> {
  const url = new URL(`${serverApiBaseUrl()}${path}`)
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined) url.searchParams.set(key, value)
  }

  let response: Response
  for (let attempt = 0; ; attempt++) {
    try {
      response = await withRequestSlot(() =>
        fetch(url, {
          headers: { Accept: 'application/json' },
          // 시간 제한이 없으면 백엔드가 멈췄을 때 빌드가 엉뚱한 "캐시 시간 초과" 오류로 실패한다.
          // 차례를 기다리는 시간은 세지 않도록 요청을 보낼 때 건다.
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        }),
      )
      break
    } catch (error) {
      if (error instanceof Error && error.name === 'TimeoutError') {
        throw new ApiError(`백엔드 응답 없음 (${REQUEST_TIMEOUT_MS / 1000}초): ${url.pathname}`)
      }
      const delay = connectRetryDelays()[attempt]
      if (delay === undefined) {
        // fetch의 오류 문구는 늘 'fetch failed'라서 원인을 알 수 없다. 실제 원인 코드(ECONNREFUSED 등)를 함께 남긴다.
        const cause = (error as { cause?: { code?: string; message?: string } }).cause
        const reason = [(error as Error).message, cause?.code ?? cause?.message].filter(Boolean).join(': ')
        throw new ApiError(`백엔드에 연결할 수 없음: ${url.pathname} (${reason}, ${attempt + 1}번 시도)`)
      }
      // 여러 요청이 같은 순간에 다시 몰리지 않도록 기다리는 시간을 조금씩 다르게 한다.
      await new Promise((resolve) => setTimeout(resolve, delay * (1 + Math.random())))
    }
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

/**
 * 가격이 있는 병원의 id (작은 순). 백신별 서울 전체 가격 목록에서 모은다.
 * 병원 상세 페이지를 미리 만들 목록과 사이트맵이 함께 쓴다. 두 곳이 어긋나지 않게 여기서만 만든다.
 */
export async function getListedHospitalIds(): Promise<number[]> {
  const lists = await Promise.all(VACCINES.map((vaccine) => getPrices(vaccine.code)))
  const ids = new Set(lists.flatMap((list) => list.hospitals.map((hospital) => hospital.id)))
  return [...ids].sort((a, b) => a - b)
}

/** 없는 병원이면 null. 없는 병원은 정상적으로 있을 수 있어서 오류로 보지 않는다. */
export async function getHospital(id: number): Promise<HospitalDetail | null> {
  'use cache'
  cacheLife('prices')
  return apiGet<HospitalDetail>(`/api/hospitals/${id}/`)
}
