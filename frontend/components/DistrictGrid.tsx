import Link from 'next/link'

import LinkPending from '@/components/LinkPending'
import { NAV_SWITCH } from '@/lib/navigation'
import type { DistrictOption } from '@/lib/picker'
import { resultPath, type District, type Vaccine } from '@/lib/slugs'

/**
 * 25개 구를 고르는 칸. 홈과 결과 화면의 "다른 구 보기"가 함께 쓴다.
 * 가격을 보고한 병원이 없는 구는 링크로 만들지 않고 "자료 없음"으로 보여준다.
 * 서버 부품과 브라우저 부품 양쪽에서 쓰므로 상태를 갖지 않는다.
 */
export default function DistrictGrid({
  vaccine,
  options,
  current,
  switching = false,
}: {
  vaccine: Pick<Vaccine, 'slug' | 'label'>
  options: readonly DistrictOption[]
  /** 지금 보고 있는 구 */
  current?: District
  /** 결과 화면에서 구만 바꾸는 목록인지. 그러면 페이지를 밀지 않고 보던 자리도 그대로 두며, 방문 기록도 쌓지 않는다(NAV_SWITCH). */
  switching?: boolean
}) {
  return (
    <nav aria-label={`${vaccine.label} 가격을 볼 구 고르기`}>
      {/* 칸 수는 놓인 자리의 폭에 맞춘다. 가장 긴 이름(네 글자)과 병원 수가 한 칸에 들어가는 폭이 최소다. */}
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(6rem,1fr))] gap-2">
        {options.map(({ district, count }) => {
          const isCurrent = district.slug === current?.slug
          return (
            <li key={district.slug}>
              {count > 0 || isCurrent ? (
                <Link
                  href={resultPath(vaccine, district)}
                  // 미리 받지 않는다. 25개 구를 한꺼번에 받으면 약 600KB인데, 누르는 구는 하나다.
                  prefetch={false}
                  transitionTypes={switching ? NAV_SWITCH : undefined}
                  scroll={!switching}
                  replace={switching}
                  className="chip chip-stack"
                  aria-current={isCurrent ? 'page' : undefined}
                >
                  {district.name}{' '}
                  <span className="text-sm font-normal tabular-nums">{count > 0 ? `${count}곳` : '자료 없음'}</span>
                  <LinkPending />
                </Link>
              ) : (
                <span className="chip chip-stack chip-off">
                  {district.name}{' '}
                  <span className="text-sm font-normal">자료 없음</span>
                </span>
              )}
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
