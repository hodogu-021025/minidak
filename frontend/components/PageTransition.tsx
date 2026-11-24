import { ViewTransition, type ReactNode } from 'react'

import { NAV_BACK, NAV_SWITCH } from '@/lib/navigation'

const [BACK] = NAV_BACK
const [SWITCH] = NAV_SWITCH

/**
 * 페이지 전환 애니메이션. 각 page.tsx의 내용을 이것으로 감싼다(레이아웃은 페이지를 옮겨도 남아 있어서 감싸도 움직이지 않는다).
 *
 * - 새 페이지로 갈 때(링크): 새 페이지가 오른쪽에서 들어오고, 이전 페이지는 왼쪽으로 조금 밀려난다(page-enter, page-exit).
 * - 'nav-back' 종류가 붙은 이동(머리말 뒤로가기가 앞 페이지 없이 한 단계 위로 갈 때): 반대 방향(page-back-*).
 * - 머리말 뒤로가기가 방문 기록으로 돌아갈 때는 React의 전환이 일어나지 않아서 HeaderBack이 본문을 직접 민다(같은 page-back-* 규칙).
 * - 'nav-switch' 종류가 붙은 이동(결과 화면에서 백신이나 구만 바꾸기): 같은 자리에서 내용만 바뀌므로 밀지 않는다.
 *   이전 내용은 바로 지우고 새 내용이 살짝 흐렸다가 또렷해진다(page-switch). 백신마다 요약 길이가 달라 겹치면 줄이 어긋나 보인다.
 * - 같은 페이지 안의 변화(종별 거르기, 백신 칸 고르기)는 움직이지 않는다(default="none").
 *
 * 브라우저가 View Transitions를 지원하지 않으면 움직임 없이 바로 바뀐다.
 * 감싸는 div는 흰 바탕이다. 두 페이지가 겹쳐 지나갈 때 아래 페이지 글자가 비치지 않게 한다.
 */
export default function PageTransition({ children }: { children: ReactNode }) {
  return (
    <ViewTransition
      enter={{ [BACK]: 'page-back-enter', [SWITCH]: 'page-switch', default: 'page-enter' }}
      exit={{ [BACK]: 'page-back-exit', [SWITCH]: 'page-switch', default: 'page-exit' }}
      default="none"
    >
      <div className="page-surface">{children}</div>
    </ViewTransition>
  )
}
