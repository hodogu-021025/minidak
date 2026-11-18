'use client'

import Link from 'next/link'
import { useId, useState } from 'react'

import DistrictGrid from '@/components/DistrictGrid'
import LinkPending from '@/components/LinkPending'
import type { VaccineOption } from '@/lib/picker'
import { resultPath } from '@/lib/slugs'

/**
 * 홈의 두 단계: 백신을 고르면 그 백신의 구 목록이 나온다.
 *
 * 소제목은 번호를 붙인 "~고르기"가 아니라 묻는 말로 쓴다. 번호와 명사형은 서류 양식처럼 읽힌다.
 * 처음에는 아무 백신도 골라 두지 않는다. 미리 골라 두면 그 백신을 권하는 것처럼 보인다.
 * 고른 백신은 브라우저의 상태로만 갖는다. 주소에 넣으면 홈이 미리 만든 페이지가 아니게 된다.
 */
export default function VaccinePicker({ vaccines }: { vaccines: readonly VaccineOption[] }) {
  const [slug, setSlug] = useState<string | null>(null)
  // 라디오 묶음의 이름. 고정된 이름을 쓰면 숨겨진 채 남은 이전 화면의 라디오와 한 묶음이 된다.
  const groupName = useId()
  const selected = vaccines.find((v) => v.slug === slug)

  return (
    <div>
      {/* fieldset은 기본으로 내용보다 좁아지지 않는다. 좁은 화면에서 넘치지 않게 그 제한을 푼다. */}
      <fieldset className="min-w-0">
        <legend className="w-full">
          <h2 className="text-2xl font-medium tracking-tight">어떤 백신 가격을 볼까요?</h2>
        </legend>
        {/* 제목의 "예방접종"과 아래의 "백신"을 잇는다. 백신이 여러 가지라는 것과 고르는 이유를 먼저 알린다. */}
        <p className="mt-2">
          대상포진 예방접종 백신은 {vaccines.length}가지이고, 백신마다 가격과 접종 횟수가 다릅니다.
        </p>
        <div className="mt-4 grid gap-2">
          {vaccines.map((vaccine) => (
            <label key={vaccine.slug} className="choice">
              <input
                type="radio"
                name={groupName}
                value={vaccine.slug}
                checked={vaccine.slug === slug}
                onChange={() => setSlug(vaccine.slug)}
              />
              <span className="text-lg font-medium">{vaccine.label}</span>{' '}
              <span className="tabular-nums">
                {vaccine.doses}회 접종 · 병원 {vaccine.hospitalCount}곳
              </span>
            </label>
          ))}
        </div>
        <p className="mt-3">
          어떤 백신을 맞을지는 병원에서 상담해 정하세요. 백신은 가격 화면에서도 바꿀 수 있습니다.
        </p>
      </fieldset>

      <section className="mt-10">
        <h2 className="text-2xl font-medium tracking-tight">어느 구에서 찾을까요?</h2>
        <p className="mt-2" aria-live="polite">
          {selected ? `${selected.label} 가격을 볼 구를 고르세요.` : '위에서 백신을 먼저 고르면 구 목록이 나옵니다.'}
        </p>
        {selected && (
          <>
            <Link href={resultPath(selected)} className="btn btn-primary mt-4 w-full">
              서울 전체 {selected.label} 가격 보기
              <LinkPending />
            </Link>
            <div className="mt-4">
              <DistrictGrid vaccine={selected} options={selected.districts} />
            </div>
          </>
        )}
      </section>
    </div>
  )
}
