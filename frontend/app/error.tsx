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
    <main className="mx-auto w-full max-w-2xl px-5 py-10">
      <h1 className="text-2xl font-bold">가격 정보를 불러오지 못했습니다</h1>
      <p className="mt-3 text-lg">잠시 후 다시 시도해 주세요.</p>
      <button
        type="button"
        onClick={() => retry()}
        className="mt-6 min-h-12 rounded-lg bg-foreground px-6 text-lg font-semibold text-background"
      >
        다시 시도
      </button>
    </main>
  )
}
