'use client'

import { useSearchParams } from 'next/navigation'
import { Fragment, Suspense, type ReactNode } from 'react'

import { contextFirst, parseResultContext } from '@/lib/hospital'

export type OrderedEntry = {
  /** 백신 슬러그. 보다가 온 백신과 맞춰 본다. */
  slug: string
  node: ReactNode
}

/**
 * 보다가 온 백신(주소의 ?item=)을 맨 앞으로 옮겨 그린다.
 *
 * 병원 페이지는 미리 만들어 두어서 서버는 꼬리표를 읽지 못한다(HeaderBack과 같은 사정).
 * 미리 만든 HTML에는 원래 순서(가나다순)로 들어가고, 브라우저에서 꼬리표를 읽어 순서를 한 번 바꾼다.
 * 싱그릭스 목록에서 왔는데 싱그릭스가 둘째나 셋째에 있으면 아래 버튼 묶음에 가려졌다.
 */
export default function ContextOrder({ entries }: { entries: readonly OrderedEntry[] }) {
  return (
    <Suspense fallback={<Entries entries={entries} />}>
      <FromContext entries={entries} />
    </Suspense>
  )
}

function FromContext({ entries }: { entries: readonly OrderedEntry[] }) {
  const vaccine = parseResultContext(useSearchParams().toString()).vaccine
  return <Entries entries={contextFirst(entries, vaccine?.slug)} />
}

function Entries({ entries }: { entries: readonly OrderedEntry[] }) {
  return entries.map((entry) => <Fragment key={entry.slug}>{entry.node}</Fragment>)
}
