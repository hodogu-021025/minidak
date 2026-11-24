/** 머리말 뒤로가기가 쓰는 이동 계산. */

import { contextListPath, parseResultContext } from './hospital'

/**
 * 머리말 뒤로가기 버튼이 가리킬 한 단계 위 페이지. 홈이면 버튼이 없으므로 null.
 * - 결과 화면(/싱그릭스, /싱그릭스/강남구)과 없는 페이지 → 홈
 * - 병원 상세 → 보다가 온 목록(?item=&sggu=). 꼬리표가 없으면 홈
 * 스크립트가 없거나 이 탭에 앞 페이지가 없을 때(공유 링크로 바로 들어옴) 쓰인다.
 * 앞 페이지가 있으면 버튼은 브라우저의 뒤로 가기로 동작한다(HeaderBack).
 */
export function headerBackHref(pathname: string, search: string): string | null {
  if (pathname === '/' || pathname === '') return null
  if (/^\/hospitals\/[^/]+\/?$/.test(pathname)) return contextListPath(parseResultContext(search)) ?? '/'
  return '/'
}

/** Navigation API(브라우저의 방문 기록 목록)의 쓰는 부분만. 없는 브라우저도 있다. */
type NavigationHistory = {
  currentEntry: { index: number } | null
  entries(): { url: string | null }[]
}

/** 이 탭에서 바로 앞 페이지의 주소. 알 수 없으면(Navigation API가 없거나 첫 페이지) null. 브라우저에서만 부른다. */
export function previousPageUrl(): string | null {
  const navigation = (window as Window & { navigation?: NavigationHistory }).navigation
  const index = navigation?.currentEntry?.index ?? 0
  if (!navigation || index < 1) return null
  return navigation.entries()[index - 1]?.url ?? null
}

/** 앞 페이지가 이 사이트의 페이지인지. 다른 사이트에서 왔으면 뒤로 가기 대신 한 단계 위로 보낸다. */
export function isSameSite(previousUrl: string | null, origin: string): boolean {
  if (!previousUrl) return false
  try {
    return new URL(previousUrl).origin === origin
  } catch {
    return false
  }
}
