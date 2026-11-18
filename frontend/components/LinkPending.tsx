'use client'

import { useLinkStatus } from 'next/link'

/**
 * 누른 링크 위에 "불러오는 중" 표시를 덮는다. <Link> 안에 넣어서 쓴다.
 *
 * 결과 화면은 새 화면이 다 올 때까지 이전 화면이 남는다(app/[vaccine]/[district]/page.tsx의 instant 설명).
 * 느린 회선에서는 그동안 눌렀는지 알 수 없으므로, 누른 칸의 색을 바꿔 알려 준다.
 * 빨리 넘어갈 때 깜빡이지 않도록 조금 기다렸다가 나타난다(globals.css의 .link-pending).
 */
export default function LinkPending() {
  const { pending } = useLinkStatus()
  return <span aria-hidden="true" className="link-pending" data-pending={pending ? '' : undefined} />
}
