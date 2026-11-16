import Link from 'next/link'

import { SITE_NAME } from '@/lib/config'
import { VACCINES, resultPath } from '@/lib/slugs'

// 홈 화면은 구현 순서 3단계에서 만든다. 지금은 결과 화면으로 가는 길만 둔다.
export default function Home() {
  return (
    <div className="wrap py-10 lg:py-14">
      <h1 className="text-3xl font-normal tracking-tight sm:text-4xl">{SITE_NAME} 서울 예방접종 가격 비교</h1>
      <p className="mt-4 text-lg">대상포진 백신을 고르면 서울 병원의 가격을 낮은 순으로 보여줍니다.</p>
      <nav aria-label="백신 고르기" className="mt-6 flex flex-wrap gap-2">
        {VACCINES.map((vaccine) => (
          <Link key={vaccine.slug} href={resultPath(vaccine)} className="chip">
            {vaccine.label}
          </Link>
        ))}
      </nav>
    </div>
  )
}
