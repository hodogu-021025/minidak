import { describe, expect, it } from 'vitest'

import { headerBackHref, isSameSite } from './navigation'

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
