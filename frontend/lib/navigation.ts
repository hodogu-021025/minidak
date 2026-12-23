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

/** 방문 기록의 한 칸(history.state)에 적어 두는 순서 값의 이름. */
const DEPTH_KEY = 'minidakDepth'

/** 방문 기록에서 쓰는 부분만. 테스트에서는 가짜 기록을 넣는다. */
type EntryHistory = Pick<History, 'state' | 'pushState' | 'replaceState'>

const watched = new WeakSet<EntryHistory>()

/** 지금 칸이 이 사이트 안에서 몇 번째인지. 처음 들어온 칸이거나 적힌 값이 없으면 0. */
export function historyDepth(history: Pick<History, 'state'>): number {
  const depth: unknown = history.state?.[DEPTH_KEY]
  return typeof depth === 'number' ? depth : 0
}

/**
 * Navigation API가 없는 브라우저(Safari 26.2 전, Firefox 147 전)에서 앞 페이지가 이 사이트인지 알기 위한 표시.
 * 칸을 쌓을 때(pushState)마다 순서를 1씩 늘려 그 칸에 적고, 칸을 바꿀 때(replaceState)는 그대로 둔다.
 * 값이 칸에 붙어 있어서 뒤로 가거나 새로고침해도, 다른 사이트에 갔다가 돌아와도 맞는다.
 */
export function watchHistoryDepth(history: EntryHistory): void {
  if (watched.has(history)) return
  watched.add(history)
  const push = history.pushState.bind(history)
  const replace = history.replaceState.bind(history)
  history.pushState = (state, unused, url) => push({ ...state, [DEPTH_KEY]: historyDepth(history) + 1 }, unused, url)
  history.replaceState = (state, unused, url) => replace({ ...state, [DEPTH_KEY]: historyDepth(history) }, unused, url)
}

/** 이 브라우저가 앞 페이지의 주소를 알려 주는지(Navigation API). */
export function hasNavigationApi(): boolean {
  return Boolean((window as Window & { navigation?: NavigationHistory }).navigation)
}

/** 이 탭에서 바로 앞 페이지가 이 사이트의 페이지인지. 브라우저에서만 부른다. */
export function cameFromThisSite(): boolean {
  if (hasNavigationApi()) return isSameSite(previousPageUrl(), window.location.origin)
  return historyDepth(window.history) > 0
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
