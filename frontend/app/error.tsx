'use client' // 오류 화면은 클라이언트 부품이어야 한다.

import { useEffect } from 'react'

/**
 * 페이지를 그리다 실패했을 때(주로 백엔드 장애) 보여주는 화면.
 * 운영 환경에서는 오류 내용이 브라우저로 내려오지 않으므로 사용자에게는 일반 안내만 보여준다.
 */
export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <div className="wrap py-10 lg:py-14">
      <h1 className="text-3xl font-normal tracking-tight sm:text-4xl">가격 정보를 불러오지 못했습니다</h1>
      <p className="mt-4 text-lg">잠시 후 다시 시도해 주세요.</p>
      <button type="button" onClick={() => retry()} className="btn btn-primary mt-6">
        다시 시도
      </button>
    </div>
  )
}
