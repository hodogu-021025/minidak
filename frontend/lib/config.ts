/** 서비스 이름. 바꿀 때는 여기만 고친다. */
export const SITE_NAME = '미니닥'

/**
 * 서버(페이지 생성)가 백엔드를 부를 때 쓰는 주소.
 * 브라우저로 내려가지 않는다. 이용 기록은 브라우저용 주소(NEXT_PUBLIC_API_BASE_URL)를 따로 쓴다.
 */
export function serverApiBaseUrl(): string {
  return trimSlash(process.env.API_BASE_URL || 'http://127.0.0.1:8000')
}

/** 사이트의 공개 주소. 대표 주소(canonical)와 공유 미리보기의 기준이 된다. */
export function siteUrl(): string {
  return trimSlash(process.env.SITE_URL || 'http://localhost:3000')
}

function trimSlash(url: string): string {
  return url.replace(/\/+$/, '')
}
