import type { Metadata } from 'next'
import Link from 'next/link'
import type { ReactNode } from 'react'

import PageTransition from '@/components/PageTransition'
import { pageMetadata } from '@/lib/seo'
import { resultPath } from '@/lib/slugs'
import {
  CHECKED_ON_LABEL,
  COMMON_NOTES,
  COMMON_SOURCES,
  VACCINE_INFO,
  type Source,
  type VaccineInfo,
} from '@/lib/vaccineInfo'

export const metadata: Metadata = pageMetadata({
  title: '대상포진 백신 3가지 비교: 효과, 부작용, 맞으면 안 되는 사람',
  description:
    '스카이조스터, 싱그릭스, 조스타박스의 예방 효과, 흔한 부작용, 맞으면 안 되는 사람을 식약처 허가사항으로 정리했습니다.',
  path: '/guide',
})

/**
 * 백신 알아보기. 세 백신의 효과, 부작용, 맞으면 안 되는 사람을 식약처 허가사항으로 정리한다(lib/vaccineInfo.ts).
 * 한눈에 보기 → 백신별 자세히 → 공통 안내 → 출처 순으로 쌓인다. 백신 순서는 다른 화면과 같은 가나다순이다.
 * 어떤 백신을 권하지 않는다. 맨 위와 백신마다 의사와 상담하라는 문장을 둔다.
 */
export default function GuidePage() {
  return (
    <PageTransition>
      <div className="wrap grid grid-cols-[minmax(0,1fr)] gap-y-12 py-10">
        <div>
          <h1 className="text-3xl font-normal tracking-tight">대상포진 백신 3가지 알아보기</h1>
          <p className="mt-4 text-lg">
            서울 병원에서 맞을 수 있는 대상포진 백신은 3가지입니다. 예방 효과, 흔한 부작용, 맞으면 안 되는 사람이 서로
            다릅니다. 식약처 허가사항을 요약했습니다.
          </p>
          <p className="mt-3 text-lg font-medium">어떤 백신을 맞을지는 의사와 상담해 정하세요.</p>
        </div>

        <section>
          <h2 className="text-2xl font-medium tracking-tight">한눈에 보기</h2>
          <ul className="mt-4 divide-y divide-line border-y border-line">
            {VACCINE_INFO.map((info) => (
              <li key={info.slug} className="py-4">
                <p className="text-lg font-medium">{info.label}</p>
                <dl className="mt-1 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1">
                  <dt className="text-muted">접종</dt>
                  <dd>
                    {info.kind}, {info.doses}회
                  </dd>
                  <dt className="text-muted">예방 효과</dt>
                  <dd>{info.efficacyHeadline}</dd>
                  <dt className="text-muted">면역저하자</dt>
                  <dd>{info.immunocompromised}</dd>
                </dl>
              </li>
            ))}
          </ul>
        </section>

        {VACCINE_INFO.map((info) => (
          <VaccineSection key={info.slug} info={info} />
        ))}

        <section>
          <h2 className="text-2xl font-medium tracking-tight">모든 백신에 해당하는 것</h2>
          <Bullets items={COMMON_NOTES} className="mt-4" />
        </section>

        <section className="rounded-lg bg-surface p-5">
          <h2 className="text-xl font-medium tracking-tight">출처</h2>
          <p className="mt-2 text-muted">{CHECKED_ON_LABEL}에 확인한 내용입니다. 허가사항은 바뀔 수 있습니다.</p>
          <ul className="mt-3 space-y-2">
            {[...VACCINE_INFO.map((info) => info.source), ...COMMON_SOURCES].map((source) => (
              <li key={source.url}>
                <SourceLink source={source} />
              </li>
            ))}
          </ul>
        </section>
      </div>
    </PageTransition>
  )
}

function VaccineSection({ info }: { info: VaccineInfo }) {
  return (
    <section>
      <h2 className="text-2xl font-medium tracking-tight">{info.label}</h2>
      <p className="mt-1 text-muted">
        {info.kind} · {info.maker}
      </p>
      <dl className="mt-5 space-y-6">
        <Item term="접종">
          <p>{info.schedule}</p>
        </Item>
        <Item term="예방 효과">
          <Bullets items={info.efficacy} />
        </Item>
        <Item term="흔한 부작용">
          <Bullets items={info.sideEffects} />
        </Item>
        <Item term="맞으면 안 되는 사람">
          <Bullets items={info.notFor} />
        </Item>
        <Item term="알아둘 점">
          <Bullets items={info.notes} />
        </Item>
      </dl>
      <Link href={resultPath(info)} className="link mt-5 inline-flex min-h-12 items-center">
        서울 전체 {info.label} 가격 보기
      </Link>
    </section>
  )
}

function Item({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-lg font-medium">{term}</dt>
      <dd className="mt-2">{children}</dd>
    </div>
  )
}

function Bullets({ items, className = '' }: { items: readonly string[]; className?: string }) {
  return (
    <ul className={`list-disc space-y-2 pl-5 marker:text-muted ${className}`}>
      {items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  )
}

function SourceLink({ source }: { source: Source }) {
  return (
    <a href={source.url} target="_blank" rel="noopener noreferrer" className="link">
      {source.name}
    </a>
  )
}
