/** 머리말 뒤로가기가 쓰는 이동 계산. */

import { contextListPath, parseResultContext } from './hospital'
import { DISTRICT_PICKER_SEGMENT, districtPickerPath, findDistrict, findVaccine } from './slugs'

/**
 * 머리말 뒤로가기 버튼이 가리킬 한 단계 위 페이지. 홈이면 버튼이 없으므로 null.
 * 화면의 순서는 홈 → 구 고르기 → 결과 → 병원 상세다.
 * - 구 고르기(/싱그릭스/districts), 백신 알아보기, 없는 페이지 → 홈
 * - 결과 화면(/싱그릭스, /싱그릭스/강남구) → 그 백신의 구 고르기
 * - 병원 상세 → 보다가 온 목록(?item=&sggu=). 꼬리표가 없으면 홈
 * 스크립트가 없거나 이 탭에 앞 페이지가 없을 때(공유 링크로 바로 들어옴) 쓰인다.
 * 앞 페이지가 있으면 버튼은 브라우저의 뒤로 가기로 동작한다(HeaderBack).
 */
export function headerBackHref(pathname: string, search: string): string | null {
  if (pathname === '/' || pathname === '') return null
  if (/^\/hospitals\/[^/]+\/?$/.test(pathname)) return contextListPath(parseResultContext(search)) ?? '/'
  const [first, second, ...rest] = pathname.split('/').filter(Boolean)
  const vaccine = findVaccine(first ?? '')
  if (!vaccine || rest.length > 0 || second === DISTRICT_PICKER_SEGMENT) return '/'
  if (second === undefined || findDistrict(second)) return districtPickerPath(vaccine)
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

/**
 * 페이지 전환 종류(components/PageTransition). 링크의 transitionTypes에 붙인다.
 * - NAV_BACK: 한 단계 위로 돌아가는 이동. 왼쪽에서 돌아온다.
 * - NAV_SWITCH: 같은 화면에서 백신이나 구만 바꾸는 이동. 밀지 않고 새 내용이 살짝 흐렸다가 또렷해진다. 보던 자리도 그대로 둔다(scroll={false}).
 *   방문 기록도 쌓지 않는다(replace). 그래야 뒤로가기가 바꾼 횟수만큼이 아니라 실제 단계(병원 → 목록 → 구 고르기 → 홈)대로 움직인다.
 * 붙이지 않은 링크는 새 페이지로 들어가는 이동이다. 오른쪽에서 들어온다.
 */
export const NAV_BACK = ['nav-back']
export const NAV_SWITCH = ['nav-switch']
