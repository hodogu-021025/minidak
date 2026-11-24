'use client'

import type { MouseEvent } from 'react'

import PhoneText from '@/components/PhoneText'
import type { HospitalDetail } from '@/lib/api'
import { homepageUrl, mapSearchUrl, resultContextCodes, telHref } from '@/lib/hospital'
import { track, type EventKind } from '@/lib/track'

export type ActionHospital = Pick<HospitalDetail, 'id' | 'name' | 'sido_name' | 'sggu_name' | 'phone' | 'homepage'>

/**
 * 행동 버튼: 지도, 전화, 홈페이지. 이 서비스의 핵심 지표가 이 버튼들의 클릭이다.
 * 누르면 이용 기록(click_map, click_call, click_homepage)을 보낸다. 기록은 이 부품에서만 보낸다.
 *
 * - 지도는 항상 나온다. 좌표가 없어서 카카오맵 검색 결과로 보낸다.
 * - 전화와 홈페이지는 값이 있을 때만 나온다.
 * - 주 버튼(주황)은 지도 하나다.
 * - 버튼들이 한 줄을 나눠 채운다. 한 줄에 다 들어가지 않으면 줄마다 꽉 채워 쌓인다.
 * - 기록은 링크 이동을 막거나 늦추지 않는다. 지도와 홈페이지는 새 창으로 열린다.
 */
export default function HospitalActions({ hospital }: { hospital: ActionHospital }) {
  const tel = telHref(hospital.phone)
  const homepage = homepageUrl(hospital.homepage)

  /** 왼쪽 클릭, 키보드(Enter), 가운데 클릭(새 탭)을 모두 센다. 오른쪽 클릭은 세지 않는다. */
  const recordOn = (kind: EventKind) => {
    const record = () => track({ kind, hospital: hospital.id, ...resultContextCodes(window.location.search) })
    return {
      onClick: record,
      onAuxClick: (event: MouseEvent) => {
        if (event.button === 1) record()
      },
    }
  }

  return (
    <div className="flex flex-wrap gap-2">
      <a
        href={mapSearchUrl(hospital)}
        target="_blank"
        rel="noopener noreferrer"
        className="btn btn-primary grow px-4"
        {...recordOn('click_map')}
      >
        {/* 버튼 글자는 짧게 둔다. 큰 글자에서 칸보다 길면 글자가 줄을 바꾼다. */}
        지도에서 보기
        <NewWindow />
      </a>
      {tel && hospital.phone && (
        <a href={tel} className="btn btn-secondary grow px-4 tabular-nums" {...recordOn('click_call')}>
          {/*
            번호까지 넣으면 버튼이 길어서 큰 글자에서는 한 줄에 다 들어가지 않는다(320px, 글자 200%).
            "전화 걸기"와 번호 사이에서 먼저 줄을 바꾸고, 그래도 넘치면 번호의 하이픈 뒤에서 바꾼다(PhoneText).
            .btn이 inline-flex라서 글자를 span 하나로 묶어야 그 안에서 줄이 바뀐다.
          */}
          <span>
            <span className="whitespace-nowrap">전화 걸기</span> <PhoneText phone={hospital.phone} />
          </span>
        </a>
      )}
      {homepage && (
        <a
          href={homepage}
          target="_blank"
          rel="noopener noreferrer"
          className="btn btn-secondary grow px-4"
          {...recordOn('click_homepage')}
        >
          홈페이지 열기
          <NewWindow />
        </a>
      )}
    </div>
  )
}

/** 새 창으로 열린다는 것을 화면 낭독기에 알린다. */
function NewWindow() {
  return <span className="sr-only"> (새 창)</span>
}
