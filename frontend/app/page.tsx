import { SITE_NAME } from '@/lib/config'

// 홈 화면은 구현 순서 3단계에서 만든다. 지금은 빌드 확인용 자리만 둔다.
export default function Home() {
  return (
    <main className="mx-auto w-full max-w-2xl px-5 py-10">
      <h1 className="text-2xl font-bold">{SITE_NAME}</h1>
      <p className="mt-2 text-lg">서울 예방접종 가격 비교 (준비 중)</p>
    </main>
  )
}
