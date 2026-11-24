'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { Suspense, type MouseEvent } from 'react'

import LinkPending from '@/components/LinkPending'
import { contextBackLink, parseResultContext, shouldGoBack, type BackLink as BackLinkData } from '@/lib/hospital'

/**
 * 가격 목록으로 돌아가는 링크.
 *
 * 병원 페이지는 미리 만들어 두므로 서버는 주소의 꼬리표(?item=&sggu=)를 읽지 못한다.
 * 그래서 미리 만든 HTML에는 기본 링크(fallback)를 넣고, 브라우저에서 꼬리표를 읽어
 * 보다가 온 목록으로 바꾼다. 스크립트가 없어도 기본 링크로 동작한다.
 *
 * 바로 앞 페이지가 그 목록이면 누를 때 브라우저의 뒤로 가기로 처리한다(shouldGoBack).
 * 링크로 새로 열면 목록 맨 위에서 시작하지만, 뒤로 가기는 보던 자리를 돌려준다.
 */
export default function BackLink({ fallback }: { fallback: BackLinkData }) {
  return (
    <Suspense fallback={<Anchor link={fallback} />}>
      <FromContext fallback={fallback} />
    </Suspense>
  )
}

function FromContext({ fallback }: { fallback: BackLinkData }) {
  const context = parseResultContext(useSearchParams().toString())
  return <Anchor link={contextBackLink(context) ?? fallback} />
}

/** Navigation API(브라우저의 방문 기록 목록)의 쓰는 부분만. 없는 브라우저도 있다. */
type NavigationHistory = {
  currentEntry: { index: number } | null
  entries(): { url: string | null }[]
}

/** 이 탭에서 바로 앞 페이지의 주소. 알 수 없으면 null. */
function previousPageUrl(): string | null {
  const navigation = (window as Window & { navigation?: NavigationHistory }).navigation
  const index = navigation?.currentEntry?.index ?? 0
  if (!navigation || index < 1) return null
  return navigation.entries()[index - 1]?.url ?? null
}

function Anchor({ link }: { link: BackLinkData }) {
  const router = useRouter()

  const onClick = (event: MouseEvent<HTMLAnchorElement>) => {
    // 새 탭이나 새 창으로 열려는 클릭은 링크 그대로 둔다.
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    if (!shouldGoBack(link.href, previousPageUrl(), window.location.origin)) return
    event.preventDefault()
    router.back()
  }

  return (
    <Link href={link.href} onClick={onClick} className="link relative inline-flex min-h-12 items-center rounded-sm">
      {link.label}
      <LinkPending />
    </Link>
  )
}
