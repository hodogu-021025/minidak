import { afterEach, describe, expect, it, vi } from 'vitest'

import { SHARE_IMAGE, isLocalSiteUrl, pageMetadata, siteVerification, sitemapEntries } from './seo'

describe('로컬 주소 판별', () => {
  it('개발 주소는 로컬이다', () => {
    for (const url of [
      'http://localhost:3000',
      'http://127.0.0.1:3000',
      'http://0.0.0.0:3000',
      'http://[::1]:3000',
      'http://minidak.localhost',
      'http://minidak.test',
      'http://192.168.0.43:3000',
      'http://10.0.0.5',
      'http://172.20.1.1',
      'not a url',
    ]) {
      expect(isLocalSiteUrl(url)).toBe(true)
    }
  })

  it('공개 주소는 로컬이 아니다', () => {
    for (const url of ['https://minidak.kr', 'https://minidak.vercel.app', 'https://172.32.0.1', 'https://example.com']) {
      expect(isLocalSiteUrl(url)).toBe(false)
    }
  })
})

describe('페이지 메타데이터', () => {
  afterEach(() => vi.unstubAllEnvs())

  const input = { title: '강남구 싱그릭스 가격 비교', description: '설명', path: '/shingrix/gangnam' }

  it('제목, 설명, 대표 주소가 공유 태그와 같이 움직인다', () => {
    vi.stubEnv('SITE_URL', 'https://minidak.kr')
    const m = pageMetadata(input)
    expect(m.title).toBe('강남구 싱그릭스 가격 비교')
    expect(m.alternates?.canonical).toBe('/shingrix/gangnam')
    expect(m.openGraph).toMatchObject({
      title: '강남구 싱그릭스 가격 비교 | 미니닥',
      description: '설명',
      url: '/shingrix/gangnam',
      siteName: '미니닥',
      locale: 'ko_KR',
    })
    expect(m.twitter).toMatchObject({ card: 'summary_large_image', title: '강남구 싱그릭스 가격 비교 | 미니닥' })
  })

  it('공유 이미지를 모든 페이지에 직접 넣는다 (상위의 이미지에 기대지 않는다)', () => {
    const m = pageMetadata(input)
    expect(m.openGraph?.images).toEqual([SHARE_IMAGE])
    expect(m.twitter?.images).toEqual([{ url: SHARE_IMAGE.url, alt: SHARE_IMAGE.alt }])
    expect(SHARE_IMAGE.url).toMatch(/^\/og-v\d+\.png$/)
  })

  it('제목에 서비스 이름이 이미 있으면 붙이지 않는다', () => {
    const m = pageMetadata({ ...input, title: '서울 대상포진 예방접종 가격 비교 | 미니닥', absoluteTitle: true })
    expect(m.title).toEqual({ absolute: '서울 대상포진 예방접종 가격 비교 | 미니닥' })
    expect(m.openGraph?.title).toBe('서울 대상포진 예방접종 가격 비교 | 미니닥')
  })

  it('공개 주소의 내용 있는 페이지만 검색에 내놓는다', () => {
    vi.stubEnv('SITE_URL', 'https://minidak.kr')
    expect(pageMetadata(input).robots).toEqual({ index: true, follow: true })
    expect(pageMetadata({ ...input, empty: true }).robots).toEqual({ index: false, follow: true })
  })

  it('사이트 주소가 로컬이면 모든 페이지를 검색에서 뺀다', () => {
    vi.stubEnv('SITE_URL', '')
    expect(pageMetadata(input).robots).toEqual({ index: false, follow: true })
    vi.stubEnv('SITE_URL', 'http://localhost:3000')
    expect(pageMetadata(input).robots).toEqual({ index: false, follow: true })
  })
})

describe('사이트맵 주소', () => {
  it('홈, 백신, 가격이 있는 구, 병원을 순서대로 넣는다', () => {
    const entries = sitemapEntries({
      base: 'https://minidak.kr',
      lastModified: '2026-11-16T15:52:00+09:00',
      guideLastModified: '2026-11-26',
      vaccines: [
        { slug: 'skyzoster', districtSlugs: ['gangnam'] },
        { slug: 'zostavax', districtSlugs: [] },
      ],
      hospitalIds: [134, 46],
    })
    expect(entries.map((e) => e.url)).toEqual([
      'https://minidak.kr/',
      'https://minidak.kr/guide',
      'https://minidak.kr/skyzoster',
      'https://minidak.kr/skyzoster/districts',
      'https://minidak.kr/skyzoster/gangnam',
      'https://minidak.kr/zostavax',
      'https://minidak.kr/zostavax/districts',
      'https://minidak.kr/hospitals/134',
      'https://minidak.kr/hospitals/46',
    ])
    // 백신 알아보기는 내용을 확인한 날, 나머지는 가격 수집 시각이다.
    expect(entries.find((e) => e.url.endsWith('/guide'))?.lastModified).toBe('2026-11-26')
    expect(
      entries.filter((e) => !e.url.endsWith('/guide')).every((e) => e.lastModified === '2026-11-16T15:52:00+09:00'),
    ).toBe(true)
  })

  it('기준 시각이 없으면 수정일을 넣지 않는다', () => {
    const [home, guide] = sitemapEntries({
      base: 'https://minidak.kr',
      lastModified: null,
      guideLastModified: '2026-11-26',
      vaccines: [],
      hospitalIds: [],
    })
    expect(home).toEqual({ url: 'https://minidak.kr/' })
    expect(guide).toEqual({ url: 'https://minidak.kr/guide', lastModified: '2026-11-26' })
  })
})

describe('검색엔진 소유 확인', () => {
  it('값이 있는 것만 넣는다', () => {
    expect(siteVerification({ GOOGLE_SITE_VERIFICATION: 'g-code', NAVER_SITE_VERIFICATION: 'n-code' })).toEqual({
      google: 'g-code',
      other: { 'naver-site-verification': 'n-code' },
    })
    expect(siteVerification({ GOOGLE_SITE_VERIFICATION: 'g-code' })).toEqual({ google: 'g-code' })
    expect(siteVerification({ NAVER_SITE_VERIFICATION: ' n-code ' })).toEqual({
      other: { 'naver-site-verification': 'n-code' },
    })
  })

  it('둘 다 없거나 비어 있으면 태그를 만들지 않는다', () => {
    expect(siteVerification({})).toBeUndefined()
    expect(siteVerification({ GOOGLE_SITE_VERIFICATION: '', NAVER_SITE_VERIFICATION: '  ' })).toBeUndefined()
  })
})
