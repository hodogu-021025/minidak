'use client'

import Link from 'next/link'
import { useEffect, useId, useRef, useState, type ChangeEvent } from 'react'

import DistrictGrid from '@/components/DistrictGrid'
import LinkPending from '@/components/LinkPending'
import { pickScrollBy, type VaccineOption } from '@/lib/picker'
import { resultPath } from '@/lib/slugs'

/**
 * 홈의 두 단계: 백신을 고르면 그 백신의 구 목록이 나온다.
 *
 * 소제목은 번호를 붙인 "~고르기"가 아니라 묻는 말로 쓴다. 번호와 명사형은 서류 양식처럼 읽힌다.
 * 처음에는 아무 백신도 골라 두지 않는다. 미리 골라 두면 그 백신을 권하는 것처럼 보인다.
 * 고른 백신은 브라우저의 상태로만 갖는다. 주소에 넣으면 홈이 미리 만든 페이지가 아니게 된다.
 *
 * 휴대폰에서는 백신을 고른 뒤 나오는 구 목록이 화면 아래에 가려져서, 누른 뒤 아무 일도 없는 것처럼 보인다.
 * 그래서 손가락이나 마우스로 고르면 구 목록이 보이도록 내린다(얼마나 내릴지는 pickScrollBy).
 * - 키보드로 고를 때는 내리지 않는다. 화살표 키를 누를 때마다 선택이 바뀌어서 화면이 계속 움직인다.
 * - 스크립트나 화면 읽기 프로그램이 보내는 클릭에서도 내리지 않는다. 바뀐 안내 문구(aria-live)가 읽힌다.
 * - 초점은 옮기지 않는다. 다른 백신을 다시 고를 수 있게 둔다.
 * 어느 쪽인지는 선택을 바꾼 click 이벤트의 detail(누른 횟수)로 안다. 라디오의 onChange는 React가
 * click으로 처리하는데, 손가락·마우스는 1 이상이고 키보드와 스크립트가 만든 클릭은 0이다.
 */
export default function VaccinePicker({ vaccines }: { vaccines: readonly VaccineOption[] }) {
  const [slug, setSlug] = useState<string | null>(null)
  // 라디오 묶음의 이름. 고정된 이름을 쓰면 숨겨진 채 남은 이전 화면의 라디오와 한 묶음이 된다.
  const groupName = useId()
  const selected = vaccines.find((v) => v.slug === slug)

  const choicesRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  // 이번에 고른 뒤 내려야 하는지. 구 목록이 그려진 다음(useEffect)에 내린다.
  const scrollPending = useRef(false)

  useEffect(() => {
    if (!scrollPending.current) return
    scrollPending.current = false
    const choices = choicesRef.current
    const list = listRef.current
    if (!choices || !list) return
    const by = pickScrollBy({
      choicesBottom: choices.getBoundingClientRect().bottom,
      listTop: list.getBoundingClientRect().top,
      viewportHeight: window.innerHeight,
    })
    if (by === null) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    window.scrollBy({ top: by, behavior: reduce ? 'auto' : 'smooth' })
  }, [slug])

  function pick(next: string, event: ChangeEvent<HTMLInputElement>) {
    const native = event.nativeEvent
    scrollPending.current = native instanceof MouseEvent && native.detail > 0
    setSlug(next)
  }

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
        <div ref={choicesRef} className="mt-4 grid gap-2">
          {vaccines.map((vaccine) => (
            <label key={vaccine.slug} className="choice">
              <input
                type="radio"
                name={groupName}
                value={vaccine.slug}
                checked={vaccine.slug === slug}
                onChange={(event) => pick(vaccine.slug, event)}
              />
              <span className="text-lg font-medium">{vaccine.label}</span>{' '}
              <span className="tabular-nums">{vaccine.doses}회 접종</span>
            </label>
          ))}
        </div>
        <p className="mt-3">
          어떤 백신을 맞을지는 병원에서 상담해 정하세요. 백신은 가격 화면에서도 바꿀 수 있습니다.
        </p>
        <Link href="/guide" className="link inline-flex min-h-12 items-center">
          세 백신의 효과와 부작용 알아보기
        </Link>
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
            <div ref={listRef} className="mt-4">
              <DistrictGrid vaccine={selected} options={selected.districts} />
            </div>
          </>
        )}
      </section>
    </div>
  )
}
