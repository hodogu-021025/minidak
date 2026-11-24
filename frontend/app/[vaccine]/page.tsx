import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import PageTransition from '@/components/PageTransition'
import ResultsScreen from '@/components/results/ResultsScreen'
import { getPrices } from '@/lib/api'
import { resultDescription, resultTitle } from '@/lib/results'
import { pageMetadata } from '@/lib/seo'
import { VACCINES, findVaccine, resultPath } from '@/lib/slugs'

// 두 설정 모두 app/[vaccine]/[district]/page.tsx와 같은 이유.
export const ensureStatic = 'navigation'
export const instant = false

export function generateStaticParams() {
  return VACCINES.map((vaccine) => ({ vaccine: vaccine.slug }))
}

type Props = PageProps<'/[vaccine]'>

async function resolve(params: Props['params']) {
  const { vaccine: vaccineSlug } = await params
  const vaccine = findVaccine(vaccineSlug)
  if (!vaccine) notFound()
  return vaccine
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const vaccine = await resolve(params)
  const prices = await getPrices(vaccine.code)
  return pageMetadata({
    title: resultTitle(vaccine, undefined, prices.fetched_at),
    description: resultDescription(vaccine, undefined, prices.summary.count, prices.fetched_at),
    path: resultPath(vaccine),
    empty: prices.summary.count === 0,
  })
}

export default async function SeoulResultsPage({ params }: Props) {
  const vaccine = await resolve(params)
  return (
    <PageTransition>
      <ResultsScreen vaccine={vaccine} />
    </PageTransition>
  )
}
