import type { Metadata } from 'next'

import { SITE_NAME } from '@/lib/config'

import './globals.css'

export const metadata: Metadata = {
  title: {
    default: `${SITE_NAME} - 서울 예방접종 가격 비교`,
    template: `%s | ${SITE_NAME}`,
  },
  description: '서울 병원별 대상포진 예방접종 가격을 한눈에 비교합니다. 건강보험심사평가원 공개 자료 기준.',
}

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="ko" className="h-full antialiased">
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  )
}
