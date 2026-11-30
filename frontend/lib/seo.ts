/**
 * 검색과 공유에 쓰는 메타데이터. 모든 페이지가 pageMetadata() 하나로 만든다.
 *
 * Next.js는 레이아웃과 페이지의 메타데이터를 얕게 병합한다. openGraph나 robots를 페이지에서 정의하면
 * 레이아웃의 같은 묶음이 통째로 바뀐다. 그래서 공유 이미지와 검색 제외 여부를 여기서 매번 명시적으로 넣는다.
 */

import type { Metadata } from 'next'

import { SITE_NAME, siteUrl } from './config'
import { districtPickerPath } from './slugs'

/**
 * 공유 미리보기 이미지. 이미지를 바꾸면 파일 이름의 버전도 올린다.
 * 카카오톡 등은 미리보기를 이미지 주소 기준으로 오래 저장해서, 같은 주소면 예전 이미지가 계속 나온다.
 * 만드는 방법은 og/README.md에 있다.
 */
export const SHARE_IMAGE = {
  url: '/og-v2.png',
  width: 1200,
  height: 630,
  alt: `${SITE_NAME} - 서울 대상포진 예방접종 가격 비교`,
} as const

/** 검색엔진에 내놓으면 안 되는 주소: 로컬 개발 주소. SITE_URL을 빠뜨리고 배포했을 때를 막는다. */
export function isLocalSiteUrl(url: string): boolean {
  let host: string
  try {
    host = new URL(url).hostname.toLowerCase()
  } catch {
    return true
  }
  return (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host === '[::1]' ||
    host.endsWith('.localhost') ||
    host.endsWith('.test') ||
    /^(10|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(host)
  )
}

/** 검색엔진이 사이트를 수집해도 되는지. 사이트 주소가 로컬이면 false. */
export function siteIsIndexable(): boolean {
  return !isLocalSiteUrl(siteUrl())
}

type PageInput = {
  /** 페이지 제목. 탭에는 '제목 | 미니닥'으로 나온다. */
  title: string
  description: string
  /** 꼬리표 없는 이 페이지의 주소. 예: '/shingrix/gangnam' */
  path: string
  /** 내용이 없는 페이지(가격 0건 등). 검색에 내놓지 않는다. */
  empty?: boolean
  /** true면 제목에 '| 미니닥'을 붙이지 않는다 (제목에 이미 서비스 이름이 들어간 홈 등). */
  absoluteTitle?: boolean
}

/** 페이지 하나의 메타데이터: 제목, 설명, 대표 주소, 공유 태그, 검색 제외 여부. */
export function pageMetadata({ title, description, path, empty = false, absoluteTitle = false }: PageInput): Metadata {
  const fullTitle = absoluteTitle ? title : `${title} | ${SITE_NAME}`
  // 검색 제외 조건 두 가지(로컬 주소, 빈 페이지)는 여기서만 합친다. robots도 얕게 병합되므로
  // 다른 곳에서 따로 정하면 한쪽이 다른 쪽을 덮어쓴다.
  const indexable = siteIsIndexable() && !empty
  return {
    title: absoluteTitle ? { absolute: title } : title,
    description,
    alternates: { canonical: path },
    openGraph: {
      type: 'website',
      siteName: SITE_NAME,
      locale: 'ko_KR',
      title: fullTitle,
      description,
      url: path,
      images: [SHARE_IMAGE],
    },
    twitter: {
      card: 'summary_large_image',
      title: fullTitle,
      description,
      images: [{ url: SHARE_IMAGE.url, alt: SHARE_IMAGE.alt }],
    },
    robots: indexable ? { index: true, follow: true } : { index: false, follow: true },
  }
}

export type SitemapInput = {
  /** 사이트 주소 (끝의 / 없이) */
  base: string
  /** 데이터 기준 시각. 백신 알아보기를 뺀 모든 페이지의 수정일로 쓴다. 없으면 수정일을 넣지 않는다. */
  lastModified: string | null
  /** 백신 알아보기(/guide)의 내용을 확인한 날(lib/vaccineInfo.ts의 CHECKED_ON). 가격 수집일과 상관없다. */
  guideLastModified: string
  /** 백신별로, 가격을 보고한 병원이 있는 구의 주소 이름 */
  vaccines: { slug: string; districtSlugs: readonly string[] }[]
  /** 가격이 있는 병원 */
  hospitalIds: readonly number[]
}

export type SitemapEntry = { url: string; lastModified?: string }

/**
 * 사이트맵에 넣을 주소. 내용이 없는 페이지(가격 0건인 구, 가격이 없는 병원)는 넣지 않는다.
 * 그 페이지들은 pageMetadata의 empty로 검색 제외도 붙는다.
 */
export function sitemapEntries({
  base,
  lastModified,
  guideLastModified,
  vaccines,
  hospitalIds,
}: SitemapInput): SitemapEntry[] {
  const paths = [
    '/',
    '/guide',
    ...vaccines.flatMap(({ slug, districtSlugs }) => [
      `/${slug}`,
      districtPickerPath({ slug }),
      ...districtSlugs.map((d) => `/${slug}/${d}`),
    ]),
    ...hospitalIds.map((id) => `/hospitals/${id}`),
  ]
  return paths.map((path) => {
    const modified = path === '/guide' ? guideLastModified : lastModified
    return {
      url: path === '/' ? `${base}/` : `${base}${path}`,
      ...(modified ? { lastModified: modified } : {}),
    }
  })
}

/**
 * 검색엔진 소유 확인 태그. 값이 없는 항목은 아예 넣지 않는다(빈 태그가 찍히지 않게).
 * 네이버는 Next.js에 전용 항목이 없어서 other로 넣는다.
 */
export function siteVerification(env: {
  GOOGLE_SITE_VERIFICATION?: string
  NAVER_SITE_VERIFICATION?: string
}): Metadata['verification'] {
  const google = env.GOOGLE_SITE_VERIFICATION?.trim()
  const naver = env.NAVER_SITE_VERIFICATION?.trim()
  if (!google && !naver) return undefined
  return {
    ...(google ? { google } : {}),
    ...(naver ? { other: { 'naver-site-verification': naver } } : {}),
  }
}
