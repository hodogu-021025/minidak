import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'

import PhoneText from './PhoneText'

const nowrap = (text: string) => `<span class="whitespace-nowrap">${text}</span>`

describe('전화번호 문구', () => {
  it('하이픈 뒤에서만 줄을 바꿀 수 있다', () => {
    expect(renderToStaticMarkup(<PhoneText phone="02-2626-1114" />)).toBe(
      `${nowrap('02-')}<wbr/>${nowrap('2626-')}<wbr/>${nowrap('1114')}`,
    )
  })

  it('대표번호도 같은 규칙을 따른다', () => {
    expect(renderToStaticMarkup(<PhoneText phone="1544-7522" />)).toBe(`${nowrap('1544-')}<wbr/>${nowrap('7522')}`)
  })

  it('하이픈이 없으면 통째로 묶는다', () => {
    expect(renderToStaticMarkup(<PhoneText phone="0226261114" />)).toBe(nowrap('0226261114'))
  })
})
