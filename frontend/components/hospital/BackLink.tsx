'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Suspense } from 'react'

import LinkPending from '@/components/LinkPending'
import { contextBackLink, parseResultContext, type BackLink as BackLinkData } from '@/lib/hospital'

/**
 * 가격 목록으로 돌아가는 링크.
 *
 * 병원 페이지는 미리 만들어 두므로 서버는 주소의 꼬리표(?item=&sggu=)를 읽지 못한다.
 * 그래서 미리 만든 HTML에는 기본 링크(fallback)를 넣고, 브라우저에서 꼬리표를 읽어
 * 보다가 온 목록으로 바꾼다. 스크립트가 없어도 기본 링크로 동작한다.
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

function Anchor({ link }: { link: BackLinkData }) {
  return (
    <Link href={link.href} className="link relative inline-flex min-h-12 items-center rounded-sm">
      {link.label}
      <LinkPending />
    </Link>
  )
}
