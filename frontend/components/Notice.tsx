import { formatFetchedDate } from '@/lib/format'

/**
 * 가격을 볼 때 알아야 할 점. 결과 화면과 병원 상세 화면에 항상 넣는다.
 * 병원을 평가하거나 권하는 표현은 쓰지 않는다.
 */
export default function Notice({ fetchedAt }: { fetchedAt: string | null }) {
  return (
    <section className="rounded-lg bg-surface p-5 sm:p-6">
      <h2 className="text-2xl font-medium tracking-tight">
        가격을 볼 때 알아둘 점
      </h2>
      <ul className="mt-4 space-y-3">
        <li>
          병원이 건강보험심사평가원에 보고한 가격입니다.
          {fetchedAt && <> {formatFetchedDate(fetchedAt)}에 받아 온 자료입니다.</>}
        </li>
        <li>병원급 이상 의료기관만 나옵니다. 동네 의원은 이 자료에 없습니다.</li>
        <li>진찰료나 주사료가 따로 붙을 수 있습니다.</li>
        <li>가격은 바뀔 수 있으니 방문 전에 병원에 확인하세요.</li>
      </ul>
    </section>
  )
}
