'use client'

import type { MouseEvent } from 'react'

import PhoneText from '@/components/PhoneText'
import type { HospitalDetail } from '@/lib/api'
import { homepageUrl, mapSearchUrl, resultContextCodes, telHref } from '@/lib/hospital'
import { track, type EventKind } from '@/lib/track'

export type ActionHospital = Pick<HospitalDetail, 'id' | 'name' | 'sido_name' | 'sggu_name' | 'phone' | 'homepage'>

/**
 * 누르면 이용 기록을 보내는 속성. 왼쪽 클릭, 키보드(Enter), 가운데 클릭(새 탭)을 모두 센다.
 * 오른쪽 클릭은 세지 않는다. 기록은 링크 이동을 막거나 늦추지 않는다.
 * 이용 기록(click_map, click_call, click_homepage)은 이 파일에서만 보낸다.
 */
function recordOn(kind: EventKind, hospitalId: number) {
  const record = () =>
    track({
      kind,
      hospital: hospitalId,
      ...resultContextCodes(window.location.search),
    })
  return {
    onClick: record,
    onAuxClick: (event: MouseEvent) => {
      if (event.button === 1) record()
    },
  }
}

/**
 * 행동 버튼: 지도, 전화, 홈페이지. 이 서비스의 핵심 지표가 이 버튼들의 클릭이다.
 *
 * - 첫 줄은 지도(주 버튼, 주황) 하나가 폭 전체를 쓴다. 지도는 항상 나온다(카카오맵 검색 결과로 보낸다).
 * - 둘째 줄은 전화와 홈페이지가 반씩 나눈다. 값이 있을 때만 나오고, 하나만 있으면 그 하나가 폭 전체를 쓴다.
 *   한 칸이 7em보다 좁아지면(아주 큰 글자) 반씩 나누지 않고 한 줄씩 쓴다. 좁은 칸에 글자가 한 자씩 쌓이지 않게.
 * - 화면 아래에 붙는 묶음이라 두 줄을 넘지 않게 한다(세 줄일 때 390×844 화면의 22%를 가렸다).
 *   그래서 전화 버튼에는 번호를 넣지 않는다. 번호는 병원 정보에 따로 보인다(HospitalPhone).
 * - 지도와 홈페이지는 새 창으로 열린다.
 */
export default function HospitalActions({ hospital }: { hospital: ActionHospital }) {
  const tel = telHref(hospital.phone)
  const homepage = homepageUrl(hospital.homepage)

  return (
    <div className="flex flex-wrap gap-2">
      <a
        href={mapSearchUrl(hospital)}
        target="_blank"
        rel="noopener noreferrer"
        className="btn btn-primary basis-full px-4"
        {...recordOn('click_map', hospital.id)}
      >
        지도에서 보기
        <NewWindow />
      </a>
      {tel && (
        <a href={tel} className="btn btn-secondary flex-[1_1_7em] px-4" {...recordOn('click_call', hospital.id)}>
          전화 걸기
        </a>
      )}
      {homepage && (
        <a
          href={homepage}
          target="_blank"
          rel="noopener noreferrer"
          className="btn btn-secondary flex-[1_1_7em] px-4"
          {...recordOn('click_homepage', hospital.id)}
        >
          홈페이지 열기
          <NewWindow />
        </a>
      )}
    </div>
  )
}

/**
 * 병원 정보에 보이는 전화번호. 눌러도 전화가 걸리고, 전화 버튼과 같은 기록(click_call)을 보낸다.
 * 번호는 하이픈 뒤에서만 줄을 바꾼다(PhoneText).
 */
export function HospitalPhone({ hospital }: { hospital: Pick<HospitalDetail, 'id' | 'phone'> }) {
  const tel = telHref(hospital.phone)
  if (!tel || !hospital.phone) return null
  return (
    <a
      href={tel}
      className="link relative inline-flex min-h-12 items-center tabular-nums"
      {...recordOn('click_call', hospital.id)}
    >
      <span>
        전화 <PhoneText phone={hospital.phone} />
      </span>
    </a>
  )
}

/** 새 창으로 열린다는 것을 화면 낭독기에 알린다. */
function NewWindow() {
  return <span className="sr-only"> (새 창)</span>
}
