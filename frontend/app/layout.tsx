import type { Metadata, Viewport } from 'next'
import { Noto_Sans_KR, Onest } from 'next/font/google'
import Link from 'next/link'
import { Suspense } from 'react'

import HeaderBack from '@/components/HeaderBack'
import HeaderWatch from '@/components/HeaderWatch'
import { SITE_NAME, siteUrl } from '@/lib/config'
import { pageMetadata, siteVerification } from '@/lib/seo'

import './globals.css'

// 숫자와 영문은 Onest, 한글은 Noto Sans KR이 맡는다 (globals.css의 --font-sans).
const onest = Onest({ subsets: ['latin'], variable: '--font-onest', display: 'swap' })
// 한글 글꼴은 글자 묶음별로 나뉘어 있어 화면에 쓰인 글자의 묶음만 내려받는다. 미리 받지 않는다.
const notoSansKr = Noto_Sans_KR({ subsets: ['latin'], variable: '--font-noto-kr', display: 'swap', preload: false })

// 각 페이지는 lib/seo.ts의 pageMetadata()로 공유 태그와 검색 제외 여부를 모두 다시 정한다.
// 여기 값은 그렇게 하지 않는 화면(없는 페이지, 오류 화면)에만 남는다.
export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  ...pageMetadata({
    title: `${SITE_NAME} - 서울 예방접종 가격 비교`,
    absoluteTitle: true,
    description: '서울 병원별 대상포진 예방접종 가격을 한눈에 비교합니다. 건강보험심사평가원 공개 자료 기준.',
    path: '/',
  }),
  title: {
    default: `${SITE_NAME} - 서울 예방접종 가격 비교`,
    template: `%s | ${SITE_NAME}`,
  },
  // 대표 주소는 페이지마다 정한다. 여기에 두면 없는 페이지가 홈을 대표 주소로 갖게 된다.
  alternates: undefined,
  verification: siteVerification({
    GOOGLE_SITE_VERIFICATION: process.env.GOOGLE_SITE_VERIFICATION,
    NAVER_SITE_VERIFICATION: process.env.NAVER_SITE_VERIFICATION,
  }),
}

export const viewport: Viewport = {
  themeColor: '#ffffff',
}

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="ko" className={`${onest.variable} ${notoSansKr.variable} antialiased`}>
      <body>
        {/* 앱 화면 틀(globals.css의 .app). 넓은 화면에서도 휴대폰 폭으로 가운데에 놓인다. */}
        <div className="app">
          {/* 페이지가 옆으로 밀릴 때 머리말은 그대로 둔다(globals.css의 site-header, HeaderWatch). */}
          <header className="site-header relative border-b border-line">
            <HeaderWatch />
            <div className="wrap flex min-h-16 items-center justify-center">
              <a href="#main" className="skip-link">
                본문으로 건너뛰기
              </a>
              {/* 홈이 아닌 페이지에서 왼쪽에 뒤로가기. 주소를 읽는 부품이라 미리 만들 때 막히지 않게 Suspense로 감싼다. */}
              <Suspense fallback={null}>
                <HeaderBack />
              </Suspense>
              {/* 서비스 이름만 가운데에 둔다. 누르면 홈(백신과 구 고르기)으로 간다. */}
              <Link
                href="/"
                className="flex min-h-12 items-center text-2xl font-extrabold tracking-tight text-accent-text"
              >
                {SITE_NAME}
              </Link>
            </div>
          </header>
          <main id="main" className="flex-1">
            {children}
          </main>
          <footer className="border-t border-line">
            <div className="wrap space-y-2 py-8 text-sm text-muted">
              <p>
                가격 출처: 건강보험심사평가원 비급여 진료비 정보 (공공데이터포털, 공공누리 제1유형)
              </p>
              <p>
                이용 통계를 위해 익명 방문 번호를 이 브라우저에 저장합니다. 이름, 연락처, 접속 주소는 이용 기록에
                남기지 않습니다.
              </p>
            </div>
          </footer>
        </div>
      </body>
    </html>
  )
}
