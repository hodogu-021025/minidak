'use client'

import { useEffect } from 'react'

function siteHeader() {
  return document.querySelector('.site-header')
}

/** 머리말이 지금 화면 위로 스크롤되어 가려졌는지 바로 재서 <html data-header-off>에 적는다. */
export function markHeaderOff() {
  const header = siteHeader()
  document.documentElement.toggleAttribute('data-header-off', !!header && header.getBoundingClientRect().bottom <= 0)
}

/**
 * 머리말이 화면에서 가려지면 <html data-header-off>를 붙인다(globals.css의 site-header).
 *
 * 페이지가 옆으로 밀릴 때 머리말은 제자리에 둔다. 그런데 목록을 내려 보다가 병원을 누르면 지금 화면에는 머리말이 없고
 * 새 화면에는 있다. 이때 머리말을 제자리에 두면 아무 움직임 없이 툭 나타나서, 이름을 떼어 나머지 화면과 함께 바뀌게 한다.
 * 화면을 찍는 순간에 재면 늦으므로 미리 지켜본다.
 */
export default function HeaderWatch() {
  useEffect(() => {
    const header = siteHeader()
    if (!header) return
    const root = document.documentElement
    const observer = new IntersectionObserver(([entry]) =>
      root.toggleAttribute('data-header-off', !entry.isIntersecting),
    )
    observer.observe(header)
    return () => {
      observer.disconnect()
      root.removeAttribute('data-header-off')
    }
  }, [])
  return null
}
