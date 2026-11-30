'use client'

import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Suspense, type MouseEvent } from 'react'

import { markHeaderOff } from '@/components/HeaderWatch'
import { NAV_BACK, headerBackHref, isSameSite, previousPageUrl } from '@/lib/navigation'

/** 돌아간 페이지가 화면에 나올 때까지 기다리는 최대 시간. 넘으면 그 상태로 애니메이션을 시작한다. */
const BACK_WAIT_MS = 1500
/** 돌아간 페이지가 나왔는지 살피는 간격과, 나온 뒤 스크롤 위치가 맞춰지기를 기다리는 시간. */
const BACK_POLL_MS = 16
const BACK_SETTLE_MS = 32

/**
 * 머리말 왼쪽의 뒤로가기 버튼. 홈에서는 나오지 않는다.
 *
 * - 이 탭에서 바로 앞 페이지가 이 사이트이면 브라우저의 뒤로 가기로 동작한다. 보던 자리와 고른 칸이 그대로 돌아온다.
 *   이때 지금 본문이 오른쪽으로 빠지고 앞 페이지가 왼쪽에서 돌아오도록 직접 민다(slideBack).
 * - 앞 페이지가 없거나 다른 사이트이면(공유 링크, 검색 결과로 들어옴) 한 단계 위 페이지로 간다(headerBackHref).
 *   이때 방문 기록을 쌓지 않고 지금 칸을 바꾼다(replace). 쌓으면 위 페이지에서 ‹를 다시 누를 때
 *   방금 떠난 페이지가 "앞 페이지"가 되어 그리로 되돌아간다(결과 → 구 고르기 → 다시 결과).
 *   이 이동에는 'nav-back' 종류를 붙여 같은 방향으로 밀린다(PageTransition). 스크립트가 없을 때도 이 링크로 동작한다.
 *
 * 병원 상세의 한 단계 위는 주소의 꼬리표(?item=&sggu=)로 정해지는데, 미리 만든 HTML에서는 꼬리표를 모른다.
 * 그래서 미리 만든 HTML에는 꼬리표 없이 계산한 링크(홈)를 넣고, 브라우저에서 꼬리표를 읽어 바꾼다(ContextOrder와 같은 방식).
 */
export default function HeaderBack() {
  const pathname = usePathname()
  const fallback = headerBackHref(pathname, '')
  if (fallback === null) return null
  return (
    <Suspense fallback={<BackButton href={fallback} />}>
      <FromContext pathname={pathname} />
    </Suspense>
  )
}

function FromContext({ pathname }: { pathname: string }) {
  const href = headerBackHref(pathname, useSearchParams().toString())
  return href === null ? null : <BackButton href={href} />
}

/** 지금 화면에 보이는 페이지의 바깥 상자(PageTransition). Next는 지나온 페이지를 숨긴 채 남겨 두므로 보이는 것을 고른다. */
function visiblePage(): Element | undefined {
  return [...document.querySelectorAll('.page-surface')].find((el) => el.getClientRects().length > 0)
}

/**
 * 방문 기록으로 뒤로 가면서 본문을 왼쪽에서 오른쪽으로 민다.
 * Next는 방문 기록으로 돌아갈 때 React의 전환을 쓰지 않아서(PageTransition의 애니메이션이 일어나지 않는다)
 * 브라우저의 View Transition을 직접 시작한다. <html data-nav="back">을 붙여 지금 본문을 찍어 두고 뒤로 간 뒤,
 * 앞 페이지가 화면에 나오면 "back-new"로 바꿔 그 본문을 찍는다. 두 본문은 globals.css의 page-back-* 규칙대로 밀린다.
 * 머리말이 어느 쪽에서 스크롤로 가려져 있는지도 두 번 모두 잰다(HeaderWatch).
 * 지원하지 않는 브라우저이거나 움직임을 줄이도록 설정했으면 그냥 뒤로 간다.
 */
function slideBack(back: () => void) {
  const root = document.documentElement
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  if (!document.startViewTransition || reduce) {
    back()
    return
  }
  root.dataset.nav = 'back'
  markHeaderOff()
  const transition = document.startViewTransition(
    () =>
      new Promise<void>((resolve) => {
        const before = visiblePage()
        const startedAt = performance.now()
        back()
        const capture = () => {
          root.dataset.nav = 'back-new'
          markHeaderOff()
          resolve()
        }
        // 전환이 화면을 찍는 동안 브라우저는 그리기를 멈춰서 requestAnimationFrame이 돌지 않는다. 타이머로 살핀다.
        const wait = () => {
          const shown = visiblePage()
          if ((shown && shown !== before) || performance.now() - startedAt > BACK_WAIT_MS) {
            // 돌아간 페이지의 스크롤 위치가 맞춰질 때까지 조금 더 기다린다.
            setTimeout(capture, BACK_SETTLE_MS)
            return
          }
          setTimeout(wait, BACK_POLL_MS)
        }
        setTimeout(wait, BACK_POLL_MS)
      }),
  )
  transition.finished.finally(() => delete root.dataset.nav)
}

function BackButton({ href }: { href: string }) {
  const router = useRouter()

  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    // 새 탭이나 새 창으로 열려는 클릭은 링크 그대로 둔다.
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    // 미는 중에 한 번 더 누르면 무시한다. 그대로 두면 두 단계 뒤로 간다.
    if (document.documentElement.dataset.nav) {
      event.preventDefault()
      return
    }
    if (!isSameSite(previousPageUrl(), window.location.origin)) return
    event.preventDefault()
    slideBack(() => router.back())
  }

  return (
    <Link
      href={href}
      onClick={onClick}
      replace
      transitionTypes={NAV_BACK}
      aria-label="뒤로 가기"
      className="header-back"
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" width="28" height="28">
        <path
          d="M15 5l-7 7 7 7"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.25"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </Link>
  )
}
