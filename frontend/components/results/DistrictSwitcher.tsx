import Link from 'next/link'

import { DISTRICTS, resultPath, type District, type Vaccine } from '@/lib/slugs'

/**
 * 같은 백신의 다른 구로 옮겨 가는 목록. 평소에는 접혀 있고 누르면 25개 구가 펼쳐진다.
 * 스크립트 없이 동작하도록 <details>를 쓴다. 가격이 없는 구도 넣는다(0건 화면이 안내한다).
 */
export default function DistrictSwitcher({ vaccine, district }: { vaccine: Vaccine; district?: District }) {
  return (
    <details className="disclosure">
      <summary className="link inline-flex min-h-12 cursor-pointer items-center gap-2">
        {district ? '다른 구 보기' : '구별 가격 보기'}
      </summary>
      <nav aria-label="구 바꾸기" className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-4">
        {DISTRICTS.map((d) => (
          <Link
            key={d.slug}
            href={resultPath(vaccine, d)}
            className="chip justify-center px-2"
            aria-current={d.slug === district?.slug ? 'page' : undefined}
          >
            {d.name}
          </Link>
        ))}
      </nav>
    </details>
  )
}
