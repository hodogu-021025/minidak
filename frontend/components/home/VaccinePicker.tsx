import Link from 'next/link'

import LinkPending from '@/components/LinkPending'
import type { VaccineOption } from '@/lib/picker'
import { districtPickerPath } from '@/lib/slugs'

/**
 * 홈의 백신 고르기. 백신 칸을 누르면 그 백신의 구 고르기 페이지로 넘어간다(홈 → 구 고르기 → 결과).
 *
 * 소제목은 번호를 붙인 "~고르기"가 아니라 묻는 말로 쓴다. 번호와 명사형은 서류 양식처럼 읽힌다.
 * 칸에는 이름과 접종 횟수만 적는다. 가격을 나란히 놓으면 싼 백신을 고르라는 뜻이 된다.
 * 칸은 가나다순이고 어느 것도 골라 두지 않는다. 앞에 두거나 골라 두면 그 백신을 권하는 것처럼 보인다.
 * 오른쪽 끝의 화살표는 누르면 다음 페이지로 넘어간다는 표시다.
 */
export default function VaccinePicker({ vaccines }: { vaccines: readonly VaccineOption[] }) {
  return (
    <section>
      <h2 className="text-2xl font-medium tracking-tight">어떤 백신 가격을 볼까요?</h2>
      {/* 제목의 "예방접종"과 아래의 "백신"을 잇는다. 백신이 여러 가지라는 것과 고르는 이유를 먼저 알린다. */}
      <p className="mt-2">대상포진 예방접종 백신은 {vaccines.length}가지이고, 백신마다 가격과 접종 횟수가 다릅니다.</p>
      <ul className="mt-4 grid gap-2">
        {vaccines.map((vaccine) => (
          <li key={vaccine.slug}>
            <Link href={districtPickerPath(vaccine)} className="choice">
              <span className="text-lg font-medium">{vaccine.label}</span>
              <span className="flex items-center gap-1 tabular-nums">
                {vaccine.doses}회 접종
                <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" className="-mr-1">
                  <path
                    d="M9 5l7 7-7 7"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.25"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </span>
              <LinkPending />
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-3">어떤 백신을 맞을지는 병원에서 상담해 정하세요. 백신은 가격 화면에서도 바꿀 수 있습니다.</p>
      <Link href="/guide" className="link inline-flex min-h-12 items-center">
        세 백신의 효과와 부작용 알아보기
      </Link>
    </section>
  )
}
