import type { Item, Summary } from '@/lib/api'
import { formatWon } from '@/lib/format'

/**
 * 지역 전체의 가격 요약. 종별 필터와 관계없이 항상 지역 전체 기준이다.
 * 실험에서 켜고 끌 수 있도록 독립된 부품으로 둔다.
 */
export default function PriceSummary({
  area,
  item,
  summary,
}: {
  area: string
  item: Item
  summary: Summary
}) {
  if (summary.min === null || summary.median === null || summary.max === null) return null

  const rows = [
    { label: '가장 낮은 곳', perDose: summary.min, total: summary.total_min },
    { label: '가운데', perDose: summary.median, total: summary.total_median },
    { label: '가장 높은 곳', perDose: summary.max, total: summary.total_max },
  ]
  const multiDose = item.doses > 1

  return (
    <section>
      <h2 className="text-2xl font-medium tracking-tight">
        {area} 전체 가격
      </h2>
      <p className="mt-1 text-muted">
        병원 {summary.count}곳 기준{multiDose && ` · ${item.doses}회 맞는 백신`}
      </p>
      <dl className="mt-4">
        {rows.map((row) => (
          <div key={row.label} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line py-4">
            <dt className="whitespace-nowrap">{row.label}</dt>
            <dd className="ml-auto text-right tabular-nums">
              <span className="block text-2xl font-medium tracking-tight">
                {multiDose && <span className="text-base font-normal">1회 </span>}
                {formatWon(row.perDose)}
              </span>
              {multiDose && row.total !== null && (
                <span className="block">
                  {item.doses}회 총 {formatWon(row.total)}
                </span>
              )}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
