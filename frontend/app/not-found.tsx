import Link from 'next/link'

import PageTransition from '@/components/PageTransition'

export default function NotFound() {
  return (
    <PageTransition>
      <div className="wrap py-10">
        <h1 className="text-3xl font-normal tracking-tight">없는 페이지입니다</h1>
        <p className="mt-4 text-lg">주소가 바뀌었거나 잘못 입력되었습니다.</p>
        <Link href="/" className="btn btn-primary mt-6">
          백신과 구 고르기
        </Link>
      </div>
    </PageTransition>
  )
}
