import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import PriceText from './PriceText'

const nowrap = (text: string) => `<span class="whitespace-nowrap">${text}</span>`

describe('금액 문구', () => {
  it('범위는 물결표 뒤에서 줄을 바꿀 수 있다', () => {
    expect(renderToStaticMarkup(<PriceText text="200,000~250,000원" />)).toBe(
      `${nowrap('200,000~')}<wbr/>${nowrap('250,000원')}`,
    )
  })

  it('띄어쓰기에서도 바꿀 수 있고, 금액 안에서는 바꾸지 않는다', () => {
    expect(renderToStaticMarkup(<PriceText text="2회 총 400,000~500,000원" />)).toBe(
      `${nowrap('2회')} ${nowrap('총')} ${nowrap('400,000~')}<wbr/>${nowrap('500,000원')}`,
    )
  })

  it('범위가 아니면 줄바꿈 자리를 넣지 않는다', () => {
    expect(renderToStaticMarkup(<PriceText text="250,000원" />)).toBe(nowrap('250,000원'))
  })
})
