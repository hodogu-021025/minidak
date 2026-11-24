'use client'

import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Suspense, type MouseEvent } from 'react'

import { headerBackHref, isSameSite, previousPageUrl } from '@/lib/navigation'

/**
 * 머리말 왼쪽의 뒤로가기 버튼. 홈에서는 나오지 않는다.
 *
 * - 이 탭에서 바로 앞 페이지가 이 사이트이면 브라우저의 뒤로 가기로 동작한다. 보던 자리와 고른 칸이 그대로 돌아온다.
 * - 앞 페이지가 없거나 다른 사이트이면(공유 링크, 검색 결과로 들어옴) 한 단계 위 페이지로 간다(headerBackHref).
 *   스크립트가 없을 때도 이 링크로 동작한다.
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

function BackButton({ href }: { href: string }) {
  const router = useRouter()

  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    // 새 탭이나 새 창으로 열려는 클릭은 링크 그대로 둔다.
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    if (!isSameSite(previousPageUrl(), window.location.origin)) return
    event.preventDefault()
    router.back()
  }

  return (
    <Link href={href} onClick={onClick} aria-label="뒤로 가기" className="header-back">
      <svg aria-hidden="true" viewBox="0 0 24 24" width="28" height="28">
        <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </Link>
  )
}
