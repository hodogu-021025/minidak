import Link from 'next/link'

export default function NotFound() {
  return (
    <div className="wrap py-10 lg:py-14">
      <h1 className="text-3xl font-normal tracking-tight sm:text-4xl">없는 페이지입니다</h1>
      <p className="mt-4 text-lg">주소가 바뀌었거나 잘못 입력되었습니다.</p>
      <Link href="/" className="btn btn-primary mt-6">
        백신과 구 고르기
      </Link>
    </div>
  )
}
