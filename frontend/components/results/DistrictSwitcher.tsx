import DistrictGrid from '@/components/DistrictGrid'
import type { DistrictOption } from '@/lib/picker'
import type { District, Vaccine } from '@/lib/slugs'

/**
 * 같은 백신의 다른 구로 옮겨 가는 목록. 평소에는 접혀 있고 누르면 25개 구가 펼쳐진다.
 * 스크립트 없이 동작하도록 <details>를 쓴다.
 */
export default function DistrictSwitcher({
  vaccine,
  district,
  options,
  className,
}: {
  vaccine: Vaccine
  district?: District
  options: readonly DistrictOption[]
  className?: string
}) {
  return (
    <details className={className ? `disclosure ${className}` : 'disclosure'}>
      <summary className="link inline-flex min-h-12 cursor-pointer items-center gap-2">
        {district ? '다른 구 보기' : '구별 가격 보기'}
      </summary>
      <div className="mt-2">
        <DistrictGrid vaccine={vaccine} options={options} current={district} switching />
      </div>
    </details>
  )
}
