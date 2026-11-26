import Link from 'next/link'

import { CHECKED_ON_LABEL, vaccineInfo } from '@/lib/vaccineInfo'

/**
 * 결과 화면의 백신 요약: 접종, 예방 효과, 흔한 부작용, 면역저하자. 자세한 내용은 안내 페이지(/guide)로 보낸다.
 * 병원 목록 아래, "가격을 볼 때 알아둘 점" 위에 둔다. 첫 화면에 병원이 보이게 맞춘 배치를 건드리지 않기 위해서다.
 * 공유 링크로 결과 화면에 바로 들어온 사람은 홈의 안내 링크를 보지 못하므로 여기에도 둔다.
 */
export default function VaccineBrief({ slug }: { slug: string }) {
  const info = vaccineInfo(slug)
  if (!info) return null
  return (
    <section className="rounded-lg border border-line p-5">
      <h2 className="text-2xl font-medium tracking-tight">{info.label} 알아두기</h2>
      <dl className="mt-4 space-y-3">
        <div>
          <dt className="text-muted">접종</dt>
          <dd>
            {info.kind}, {info.schedule}
          </dd>
        </div>
        <div>
          <dt className="text-muted">예방 효과</dt>
          <dd>{info.efficacyHeadline}</dd>
        </div>
        <div>
          <dt className="text-muted">흔한 부작용</dt>
          <dd>{info.sideEffectHeadline}</dd>
        </div>
        <div>
          <dt className="text-muted">면역이 떨어진 사람</dt>
          <dd>{info.immunocompromised}</dd>
        </div>
      </dl>
      <p className="mt-4 text-muted">식약처 허가사항 기준, {CHECKED_ON_LABEL} 확인.</p>
      <p className="mt-2">어떤 백신을 맞을지는 의사와 상담해 정하세요.</p>
      <Link href="/guide" className="link mt-1 inline-flex min-h-12 items-center">
        세 백신의 효과와 부작용 비교하기
      </Link>
    </section>
  )
}
