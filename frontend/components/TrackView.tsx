'use client'

import { useEffect, useRef } from 'react'

import { resultContextCodes } from '@/lib/hospital'
import { track, type EventInput } from '@/lib/track'

/**
 * 화면 조회 기록. 화면에 아무것도 그리지 않는다.
 *
 * 화면이 열릴 때 한 번만 보낸다. 이 버전의 Next.js는 다른 화면으로 넘어가도 이전 화면을 숨긴 채
 * 남겨 두었다가, 그 화면으로 돌아오면(뒤로 가기든 링크든) 다시 보여주면서 이펙트를 다시 실행한다.
 * 이때 다시 세지 않도록 보냈는지를 ref에 남긴다(ref는 숨겨졌다 돌아와도 유지된다).
 * 그래서 한 탭에서 같은 화면은 한 번만 센다.
 *
 * withContext: 주소의 꼬리표(?item=&sggu=)를 읽어 백신과 구를 채운다. 병원 상세에서 쓴다.
 * 꼬리표는 브라우저에서만 읽는다. 서버에서 읽으면 페이지를 미리 만들 수 없다.
 */
export default function TrackView({ event, withContext = false }: { event: EventInput; withContext?: boolean }) {
  const sent = useRef(false)

  useEffect(() => {
    if (sent.current) return
    sent.current = true
    track(withContext ? { ...event, ...resultContextCodes(window.location.search) } : event)
    // 화면이 열릴 때 한 번만 보낸다. 값이 바뀌어도 다시 보내지 않는다.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return null
}
