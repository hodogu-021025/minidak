import { describe, expect, it } from 'vitest'

import { headerBackHref, historyDepth, isSameSite, watchHistoryDepth } from './navigation'

describe('머리말 뒤로가기가 가리킬 곳', () => {
  it('홈에는 버튼이 없다', () => {
    expect(headerBackHref('/', '')).toBeNull()
  })

  it('구 고르기와 백신 알아보기는 홈으로', () => {
    expect(headerBackHref('/shingrix/districts', '')).toBe('/')
    expect(headerBackHref('/guide', '')).toBe('/')
  })

  it('결과 화면은 그 백신의 구 고르기로', () => {
    expect(headerBackHref('/shingrix', '')).toBe('/shingrix/districts')
    expect(headerBackHref('/shingrix/gangnam', '?notrack=1')).toBe('/shingrix/districts')
    expect(headerBackHref('/zostavax/seocho/', '')).toBe('/zostavax/districts')
  })

  it('없는 페이지는 홈으로', () => {
    expect(headerBackHref('/nope', '')).toBe('/')
    expect(headerBackHref('/shingrix/bundang', '')).toBe('/')
    expect(headerBackHref('/shingrix/gangnam/extra', '')).toBe('/')
  })

  it('병원 상세는 보다가 온 목록으로', () => {
    expect(headerBackHref('/hospitals/74', '?item=shingrix&sggu=gangnam')).toBe('/shingrix/gangnam')
    expect(headerBackHref('/hospitals/74', '?item=skyzoster')).toBe('/skyzoster')
  })

  it('병원 상세에 꼬리표가 없으면 홈으로', () => {
    expect(headerBackHref('/hospitals/74', '')).toBe('/')
    expect(headerBackHref('/hospitals/74', '?item=nope')).toBe('/')
  })

  it('없는 페이지는 홈으로', () => {
    expect(headerBackHref('/nothing/here/at/all', '')).toBe('/')
  })
})

describe('앞 페이지가 이 사이트인지', () => {
  const origin = 'https://minidak.example'

  it('같은 사이트면 true', () => {
    expect(isSameSite(`${origin}/shingrix`, origin)).toBe(true)
  })

  it('다른 사이트, 모름, 잘못된 주소면 false', () => {
    expect(isSameSite('https://search.example/?q=대상포진', origin)).toBe(false)
    expect(isSameSite(null, origin)).toBe(false)
    expect(isSameSite('not a url', origin)).toBe(false)
  })
})

describe('방문 기록에 적는 순서 (Navigation API가 없는 브라우저)', () => {
  /** 칸을 쌓고 바꾸고 옮겨 다닐 수 있는 가짜 방문 기록. */
  function fakeHistory(first: unknown = null) {
    const entries: unknown[] = [first]
    let at = 0
    return {
      get state() {
        return entries[at]
      },
      pushState(state: unknown) {
        entries.splice(++at, entries.length, state)
      },
      replaceState(state: unknown) {
        entries[at] = state
      },
      go(delta: number) {
        at += delta
      },
    }
  }

  it('처음 들어온 칸은 0이고, 쌓을 때마다 늘고, 바꿀 때는 그대로다', () => {
    const history = fakeHistory()
    watchHistoryDepth(history)
    expect(historyDepth(history)).toBe(0)
    history.replaceState({ a: 1 })
    expect(historyDepth(history)).toBe(0)
    history.pushState({ b: 1 })
    expect(historyDepth(history)).toBe(1)
    history.replaceState({ c: 1 })
    expect(historyDepth(history)).toBe(1)
    expect(history.state).toMatchObject({ c: 1 })
  })

  it('뒤로 간 칸의 값으로 돌아오고, 거기서 다시 쌓으면 이어진다', () => {
    const history = fakeHistory()
    watchHistoryDepth(history)
    history.pushState(null)
    history.pushState(null)
    history.go(-2)
    expect(historyDepth(history)).toBe(0)
    history.pushState(null)
    expect(historyDepth(history)).toBe(1)
  })

  it('두 번 붙여도 한 번만 센다', () => {
    const history = fakeHistory()
    watchHistoryDepth(history)
    watchHistoryDepth(history)
    history.pushState(null)
    expect(historyDepth(history)).toBe(1)
  })
})
