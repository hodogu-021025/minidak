import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// 'use cache'와 cacheLife는 Next.js 실행 환경에서만 동작한다. 테스트에서는 호출만 받아 둔다.
vi.mock('next/cache', () => ({ cacheLife: vi.fn() }))
// server-only는 서버 부품 밖에서 불러오면 오류를 낸다. 테스트는 서버 코드로 취급한다.
vi.mock('server-only', () => ({}))

import { cacheLife } from 'next/cache'

import { ApiError, REQUEST_TIMEOUT_MS, apiGet, getDistricts, getHospital, getItems, getPrices } from './api'

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('apiGet', () => {
  const fetchMock = vi.fn()

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock)
    vi.stubEnv('API_BASE_URL', 'http://backend.test/')
  })

  afterEach(() => {
    fetchMock.mockReset()
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  function requestedUrl(): URL {
    return new URL(String(fetchMock.mock.calls[0][0]))
  }

  it('설정된 주소로 요청하고 값이 없는 조건은 빼고 보낸다', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ ok: true }))

    await apiGet('/api/prices/', { item: '3Z5200303', sggu: undefined })

    const url = requestedUrl()
    expect(url.origin + url.pathname).toBe('http://backend.test/api/prices/')
    expect(url.searchParams.get('item')).toBe('3Z5200303')
    expect(url.searchParams.has('sggu')).toBe(false)
  })

  it('조건 값을 주소에 안전하게 넣는다', async () => {
    fetchMock.mockResolvedValue(jsonResponse({}))
    await apiGet('/api/prices/', { item: 'a&b=c' })
    expect(requestedUrl().searchParams.get('item')).toBe('a&b=c')
  })

  it('404면 null', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ detail: 'not found' }, 404))
    await expect(apiGet('/api/hospitals/1/')).resolves.toBeNull()
  })

  it('그 밖의 실패 응답은 상태 코드와 함께 ApiError', async () => {
    fetchMock.mockResolvedValue(jsonResponse({}, 500))
    const error = (await apiGet('/api/items/').catch((e: unknown) => e)) as ApiError
    expect(error).toBeInstanceOf(ApiError)
    expect(error.status).toBe(500)
  })

  it('400도 ApiError', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ sggu: ['invalid'] }, 400))
    await expect(apiGet('/api/prices/', { item: 'x', sggu: 'bad' })).rejects.toBeInstanceOf(ApiError)
  })

  it('시간 제한을 걸어 요청한다', async () => {
    fetchMock.mockResolvedValue(jsonResponse({}))
    await apiGet('/api/items/')
    const init = fetchMock.mock.calls[0][1] as RequestInit
    expect(init.signal).toBeInstanceOf(AbortSignal)
    expect(REQUEST_TIMEOUT_MS).toBe(10_000)
  })

  it('시간 초과는 응답 없음으로 알린다', async () => {
    fetchMock.mockRejectedValue(new DOMException('The operation was aborted due to timeout', 'TimeoutError'))
    await expect(apiGet('/api/items/')).rejects.toThrow('백엔드 응답 없음 (10초)')
  })

  it('실제로 응답이 늦으면 시간 제한에 걸린다', async () => {
    // 응답하지 않는 백엔드를 흉내 내서, 시간 제한 signal이 실제로 요청을 끊는지 확인한다.
    // 10초를 기다리지 않도록 시간 제한을 1ms로 바꿔 둔다.
    fetchMock.mockImplementation((_url: URL, init: RequestInit) => {
      return new Promise((_resolve, reject) => {
        init.signal?.addEventListener('abort', () => reject(init.signal?.reason))
      })
    })
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockReturnValue(AbortSignal.timeout(1))
    await expect(apiGet('/api/items/')).rejects.toThrow(/응답 없음/)
    timeout.mockRestore()
  })

  it('연결 실패도 ApiError', async () => {
    fetchMock.mockRejectedValue(new TypeError('fetch failed'))
    await expect(apiGet('/api/items/')).rejects.toThrow(/연결할 수 없음/)
  })
})

describe('조회 함수', () => {
  const fetchMock = vi.fn()

  beforeEach(() => vi.stubGlobal('fetch', fetchMock))
  afterEach(() => {
    fetchMock.mockReset()
    vi.unstubAllGlobals()
  })

  it('백신 목록, 구 목록, 가격 목록은 404면 오류로 본다', async () => {
    // 백엔드 주소를 잘못 설정해 모든 요청이 404가 되면, 조용히 "없는 페이지"가 되지 않고 빌드가 실패해야 한다.
    fetchMock.mockImplementation(async () => jsonResponse({ detail: 'Not found.' }, 404))
    await expect(getItems()).rejects.toThrow(/404/)
    await expect(getDistricts('3Z5200303')).rejects.toThrow(/구 목록/)
    await expect(getPrices('3Z5200303', '110001')).rejects.toThrow(/가격 목록/)
  })

  it('캐시는 prices 프로필을 쓴다', async () => {
    vi.mocked(cacheLife).mockClear()
    fetchMock.mockResolvedValue(jsonResponse([]))
    await getItems()
    expect(cacheLife).toHaveBeenCalledWith('prices')
  })

  it('가격 조회는 백신과 구 코드를 보낸다', async () => {
    fetchMock.mockResolvedValue(jsonResponse({ hospitals: [] }))
    await getPrices('3Z5200303', '110001')
    const url = new URL(String(fetchMock.mock.calls[0][0]))
    expect(url.pathname).toBe('/api/prices/')
    expect(Object.fromEntries(url.searchParams)).toEqual({ item: '3Z5200303', sggu: '110001' })
  })

  it('없는 병원은 null', async () => {
    fetchMock.mockResolvedValue(jsonResponse({}, 404))
    await expect(getHospital(999999)).resolves.toBeNull()
    expect(new URL(String(fetchMock.mock.calls[0][0])).pathname).toBe('/api/hospitals/999999/')
  })

  it('기본 백엔드 주소는 로컬 127.0.0.1:8000', async () => {
    vi.stubEnv('API_BASE_URL', '')
    fetchMock.mockResolvedValue(jsonResponse([]))
    await getItems()
    expect(new URL(String(fetchMock.mock.calls[0][0])).host).toBe('127.0.0.1:8000')
    vi.unstubAllEnvs()
  })
})
