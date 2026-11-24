'use client'

import Link from 'next/link'
import { useState } from 'react'

import LinkPending from '@/components/LinkPending'
import PriceText from '@/components/PriceText'
import type { HospitalRow } from '@/lib/api'
import { dosePriceLines } from '@/lib/format'
import { filterByType, hospitalTypeGroups } from '@/lib/results'

export type HospitalListItem = HospitalRow & {
  /** 병원 상세 주소. 서버에서 만들어 넘긴다. */
  href: string
}

/**
 * 병원 목록과 종별 필터. 필터는 브라우저에서 목록만 거른다.
 * 요약 카드는 이 필터의 영향을 받지 않는다.
 */
export default function HospitalList({
  hospitals,
  doses,
  showDistrict,
}: {
  hospitals: HospitalListItem[]
  doses: number
  /** 서울 전체 화면에서는 병원마다 구 이름을 함께 보여준다. */
  showDistrict: boolean
}) {
  const [selected, setSelected] = useState<string | null>(null)
  const groups = hospitalTypeGroups(hospitals)
  const visible = filterByType(hospitals, selected)

  return (
    <div>
      {/* 칸 높이(48px)는 그대로 두고 옆 여백만 줄인다. 390px 화면에서 한 줄에 세 칸이 들어가서, 서울 전체(일곱 칸)도 세 줄이다. */}
      {groups.length > 1 && (
        <div role="group" aria-label="병원 종류로 거르기" className="flex flex-wrap gap-1.5">
          <button
            type="button"
            className="chip gap-1 px-2"
            aria-pressed={selected === null}
            onClick={() => setSelected(null)}
          >
            전체 <span className="tabular-nums">{hospitals.length}</span>
          </button>
          {groups.map((group) => (
            <button
              key={group.cl_cd}
              type="button"
              className="chip gap-1 px-2"
              aria-pressed={selected === group.cl_cd}
              onClick={() => setSelected(group.cl_cd)}
            >
              {group.cl_name} <span className="tabular-nums">{group.count}</span>
            </button>
          ))}
        </div>
      )}

      <p className="mt-6 text-muted" aria-live="polite">
        병원 {visible.length}곳 · 가격 낮은 순
      </p>

      <ul className="mt-2">
        {visible.map((hospital) => {
          const price = dosePriceLines(hospital, doses)
          return (
            <li key={hospital.id} className="border-b border-line">
              {/*
                미리 받지 않는다. 목록이 길어서(서울 전체 203곳) 화면을 지나가는 줄마다 병원 페이지를 받으면
                끝까지 내렸을 때 수 MB가 된다(2026-11-18 측정: 한 곳에 약 12KB × 2건). 누르면 그때 받고,
                그동안 LinkPending이 표시된다.
              */}
              <Link href={hospital.href} className="row-link" prefetch={false}>
                <span className="min-w-0">
                  <span className="row-name block text-lg">{hospital.name}</span>
                  <span className="mt-1 block text-muted">
                    {hospital.cl_name}
                    {showDistrict && ` · ${hospital.sggu_name}`}
                  </span>
                </span>
                <span className="row-price tabular-nums">
                  <span className="block text-lg font-medium">
                    {price.total !== null && <span className="text-base font-normal">1회 </span>}
                    <PriceText text={price.perDose} />
                  </span>
                  {price.total !== null && (
                    <span className="block">
                      <PriceText text={price.total} />
                    </span>
                  )}
                </span>
                <LinkPending />
              </Link>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
