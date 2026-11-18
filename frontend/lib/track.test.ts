import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  STORAGE_KEYS,
  applyOptOut,
  classifyReferrer,
  eventPayload,
  isBot,
  randomUuid,
  resolveSource,
  sourceParam,
  visitorId,
  type KeyValueStore,
} from './track'

function store(initial: Record<string, string> = {}): KeyValueStore & { values: Map<string, string> } {
  const values = new Map(Object.entries(initial))
  return {
    values,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
    removeItem: (key) => void values.delete(key),
  }
}

const ID_A = '0b6f2f3e-3c1d-4a5b-8c7d-9e0f1a2b3c4d'
const ID_B = 'c2d6a1b4-8e7f-4d3c-9b2a-1f0e9d8c7b6a'
const HOST = 'minidak.example'

describe('익명 방문 ID', () => {
  it('저장된 값이 있으면 그대로 쓴다', () => {
    const create = vi.fn(() => ID_B)
    expect(visitorId(store({ [STORAGE_KEYS.visitor]: ID_A }), create)).toBe(ID_A)
    expect(create).not.toHaveBeenCalled()
  })

  it('없으면 새로 만들어 저장한다', () => {
    const local = store()
    expect(visitorId(local, () => ID_B)).toBe(ID_B)
    expect(local.values.get(STORAGE_KEYS.visitor)).toBe(ID_B)
  })

  it('저장된 값이 UUID가 아니면 새로 만든다 (그대로 보내면 백엔드가 거절한다)', () => {
    const local = store({ [STORAGE_KEYS.visitor]: 'broken' })
    expect(visitorId(local, () => ID_B)).toBe(ID_B)
  })

  it('crypto.randomUUID가 없어도 UUID v4를 만든다', () => {
    const id = randomUuid({ getRandomValues: <T extends ArrayBufferView | null>(a: T) => a })
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  })
})

describe('?src= 값', () => {
  it('백엔드 형식(영문 소문자, 숫자, 밑줄 30자)에 맞으면 쓴다. 대문자와 앞뒤 공백은 정리한다', () => {
    expect(sourceParam('?src=kakao_open')).toBe('kakao_open')
    expect(sourceParam('?src=%20MomCafe%20')).toBe('momcafe')
  })

  it('형식에 맞지 않으면 null', () => {
    for (const search of ['', '?src=', '?src=카페', '?src=a-b', `?src=${'a'.repeat(31)}`, '?src=<x>']) {
      expect(sourceParam(search)).toBeNull()
    }
  })
})

describe('이전 사이트 분류', () => {
  it('검색과 메신저는 몇 가지로만 나눈다', () => {
    expect(classifyReferrer('https://m.search.naver.com/search.naver?query=x', HOST)).toBe('naver')
    expect(classifyReferrer('https://blog.naver.com/abc', HOST)).toBe('naver')
    expect(classifyReferrer('https://www.google.co.kr/', HOST)).toBe('google')
    expect(classifyReferrer('https://search.daum.net/search?q=x', HOST)).toBe('daum')
    expect(classifyReferrer('https://open.kakao.com/o/abc', HOST)).toBe('kakao')
  })

  it('이전 주소가 없으면 direct, 그 밖의 사이트는 other', () => {
    expect(classifyReferrer('', HOST)).toBe('direct')
    expect(classifyReferrer('https://www.example.org/', HOST)).toBe('other')
    expect(classifyReferrer('not a url', HOST)).toBe('other')
  })

  it('나라별 구글 주소도 google이다', () => {
    for (const host of ['www.google.com', 'www.google.co.kr', 'www.google.com.au', 'www.google.de']) {
      expect(classifyReferrer(`https://${host}/`, HOST)).toBe('google')
    }
  })

  it('이름만 비슷한 다른 사이트는 맞춰 보지 않는다', () => {
    for (const host of ['fakenaver.com', 'naver.com.example.org', 'google.evil.com', 'google.com.attacker.net', 'mygoogle.com']) {
      expect(classifyReferrer(`https://${host}/`, HOST)).toBe('other')
    }
  })

  it('우리 사이트에서 새 탭으로 열었으면 internal (direct로 세지 않는다)', () => {
    expect(classifyReferrer(`https://${HOST}/shingrix/gangnam`, HOST)).toBe('internal')
    expect(classifyReferrer(`https://${HOST.toUpperCase()}/`, HOST)).toBe('internal')
  })
})

describe('탭의 유입 경로', () => {
  it('?src=가 이전 사이트보다 먼저다', () => {
    expect(resolveSource(store(), '?src=kakao_open', 'https://www.google.com/', HOST)).toBe('kakao_open')
  })

  it('?src=가 없거나 형식이 틀리면 이전 사이트로 정한다', () => {
    expect(resolveSource(store(), '', 'https://www.google.com/', HOST)).toBe('google')
    expect(resolveSource(store(), '?src=카페', '', HOST)).toBe('direct')
  })

  it('처음 정한 값을 고정한다. 사이트 안에서 옮겨 다녀도 바뀌지 않는다', () => {
    const session = store()
    expect(resolveSource(session, '', 'https://search.naver.com/', HOST)).toBe('naver')
    // 다음 페이지에서는 이전 주소가 우리 사이트가 되고, 주소에 다른 ?src=가 붙어 있어도 그대로다.
    expect(resolveSource(session, '?src=other_link', `https://${HOST}/`, HOST)).toBe('naver')
  })

  it('direct도 고정한다', () => {
    const session = store()
    expect(resolveSource(session, '', '', HOST)).toBe('direct')
    expect(resolveSource(session, '', `https://${HOST}/`, HOST)).toBe('direct')
  })
})

describe('기록 제외', () => {
  it('?notrack=1이면 제외하고, 이후 주소에 값이 없어도 계속 제외한다', () => {
    const local = store()
    expect(applyOptOut(local, '?notrack=1')).toBe(true)
    expect(applyOptOut(local, '')).toBe(true)
  })

  it('?notrack=0이면 다시 기록한다', () => {
    const local = store({ [STORAGE_KEYS.optOut]: '1' })
    expect(applyOptOut(local, '?notrack=0')).toBe(false)
    expect(local.values.has(STORAGE_KEYS.optOut)).toBe(false)
  })

  it('설정이 없으면 기록한다. 다른 값은 무시한다', () => {
    expect(applyOptOut(store(), '')).toBe(false)
    expect(applyOptOut(store(), '?notrack=yes')).toBe(false)
  })
})

describe('수집기 판별', () => {
  it('검색 수집기와 자동화 브라우저를 거른다', () => {
    for (const ua of [
      'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
      'Mozilla/5.0 (compatible; Yeti/1.1; +https://naver.me/spd)',
      'Mozilla/5.0 (compatible; Daum/4.1; +http://cs.daum.net/faq/15/4118.html) Daumoa',
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/120.0 Safari/537.36',
      'facebookexternalhit/1.1',
    ]) {
      expect(isBot(ua, false)).toBe(true)
    }
    expect(isBot('Mozilla/5.0 (iPhone)', true)).toBe(true)
  })

  it('보통 브라우저는 통과한다', () => {
    expect(isBot('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 KAKAOTALK 11.0.0', false)).toBe(false)
    expect(isBot('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/142.0 Safari/537.36', false)).toBe(false)
  })
})

describe('보낼 내용', () => {
  it('값이 없는 항목은 뺀다', () => {
    expect(eventPayload({ kind: 'view_home' }, ID_A, 'direct')).toEqual({
      visitor_id: ID_A,
      kind: 'view_home',
      source: 'direct',
    })
  })

  it('있는 값은 모두 넣는다', () => {
    expect(eventPayload({ kind: 'click_map', item: '3Z5200303', sggu: '110001', hospital: 134 }, ID_A, 'naver')).toEqual({
      visitor_id: ID_A,
      kind: 'click_map',
      item: '3Z5200303',
      sggu: '110001',
      hospital: 134,
      source: 'naver',
    })
  })
})

describe('track()', () => {
  // 브라우저 전역을 흉내 내서, 순서(기록 제외 처리 → 전송)와 실패 처리를 확인한다.
  const fetchMock = vi.fn()
  let local: ReturnType<typeof store>
  let session: ReturnType<typeof store>

  function stubBrowser(search: string, userAgent = 'Mozilla/5.0 (iPhone)') {
    local = store()
    session = store()
    vi.stubGlobal('window', {
      localStorage: local,
      sessionStorage: session,
      location: { search, hostname: HOST },
      crypto: { randomUUID: () => ID_A, getRandomValues: () => new Uint8Array(16) },
    })
    vi.stubGlobal('navigator', { userAgent, webdriver: false })
    vi.stubGlobal('document', { referrer: '' })
    vi.stubGlobal('fetch', fetchMock)
  }

  beforeEach(() => {
    vi.resetModules()
    vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', 'http://backend.test/')
    fetchMock.mockReset()
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }))
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  async function freshTrack() {
    return (await import('./track')).track
  }

  it('백엔드 주소로 JSON을 보낸다', async () => {
    stubBrowser('?src=kakao_open')
    ;(await freshTrack())({ kind: 'view_results', item: '3Z5200303', sggu: '110001' })

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('http://backend.test/api/events/')
    expect(init).toMatchObject({ method: 'POST', keepalive: true, credentials: 'omit' })
    expect(JSON.parse(String(init.body))).toEqual({
      visitor_id: ID_A,
      kind: 'view_results',
      item: '3Z5200303',
      sggu: '110001',
      source: 'kakao_open',
    })
  })

  it('?notrack=1로 들어온 첫 화면의 조회부터 보내지 않는다', async () => {
    stubBrowser('?notrack=1')
    const info = vi.spyOn(console, 'info').mockImplementation(() => {})
    const track = await freshTrack()
    track({ kind: 'view_home' })
    track({ kind: 'view_home' })

    expect(fetchMock).not.toHaveBeenCalled()
    expect(info).toHaveBeenCalledTimes(1)
    info.mockRestore()
  })

  it('수집기는 보내지 않는다', async () => {
    stubBrowser('', 'Googlebot/2.1')
    ;(await freshTrack())({ kind: 'view_home' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('백엔드 주소가 설정되지 않았으면 보내지 않는다', async () => {
    stubBrowser('')
    vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', '')
    ;(await freshTrack())({ kind: 'view_home' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('전송이 실패해도 오류를 밖으로 내지 않는다', async () => {
    stubBrowser('')
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
    const track = await freshTrack()
    expect(() => track({ kind: 'view_home' })).not.toThrow()
    fetchMock.mockImplementation(() => {
      throw new TypeError('keepalive not supported')
    })
    expect(() => track({ kind: 'view_home' })).not.toThrow()
  })

  it('저장소를 쓸 수 없어도 보낸다', async () => {
    stubBrowser('')
    const broken = {
      getItem: () => {
        throw new Error('SecurityError')
      },
      setItem: () => {
        throw new Error('SecurityError')
      },
      removeItem: () => {
        throw new Error('SecurityError')
      },
    }
    vi.stubGlobal('window', { ...(globalThis.window as object), localStorage: broken, sessionStorage: broken })
    ;(await freshTrack())({ kind: 'view_home' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
