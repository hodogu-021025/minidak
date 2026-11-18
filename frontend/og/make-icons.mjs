// 아이콘 파일을 만든다. app/icon.svg와 같은 그림: 남색 바탕에 주황 점.
// - app/apple-icon.png (180×180): 아이폰 홈 화면과 즐겨찾기. iOS가 모서리를 직접 깎으므로 바탕을 끝까지 채운다.
// - app/favicon.ico (48×48): /favicon.ico를 직접 찾는 브라우저와 수집기용. PNG를 그대로 담은 ICO다.
// 사용법: node og/make-icons.mjs   (frontend 폴더에서)
import { writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'

const NAVY = [0x1f, 0x2b, 0x4d]
const ORANGE = [0xf7, 0x94, 0x1d]
const SAMPLES = 4 // 가장자리를 부드럽게 하려고 픽셀마다 4×4번 찍어 평균을 낸다

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
function crc32(buffer) {
  let c = 0xffffffff
  for (const byte of buffer) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data])
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([length, body, crc])
}

/** 한 변이 size인 정사각형 PNG. 투명도 채널을 넣는다(모두 불투명). ICO에 담는 PNG는 이 형식이어야 한다. */
function png(size) {
  const radius = (7 / 32) * size // icon.svg의 점과 같은 비율
  const center = size / 2
  const rows = []
  for (let y = 0; y < size; y++) {
    const row = Buffer.alloc(1 + size * 4) // 줄 앞의 0은 PNG의 필터 종류(없음)
    for (let x = 0; x < size; x++) {
      let inside = 0
      for (let sy = 0; sy < SAMPLES; sy++) {
        for (let sx = 0; sx < SAMPLES; sx++) {
          const dx = x + (sx + 0.5) / SAMPLES - center
          const dy = y + (sy + 0.5) / SAMPLES - center
          if (dx * dx + dy * dy <= radius * radius) inside++
        }
      }
      const t = inside / (SAMPLES * SAMPLES)
      for (let c = 0; c < 3; c++) row[1 + x * 4 + c] = Math.round(NAVY[c] + (ORANGE[c] - NAVY[c]) * t)
      row[1 + x * 4 + 3] = 255
    }
    rows.push(row)
  }
  const header = Buffer.alloc(13)
  header.writeUInt32BE(size, 0)
  header.writeUInt32BE(size, 4)
  header[8] = 8 // 채널당 8비트
  header[9] = 6 // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.concat(rows), { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

/** PNG 하나를 담은 ICO. 머리 6바이트, 항목 16바이트, 그 뒤에 PNG. */
function ico(size, image) {
  const header = Buffer.alloc(6 + 16)
  header.writeUInt16LE(1, 2) // 종류: 아이콘
  header.writeUInt16LE(1, 4) // 그림 수
  header[6] = size // 가로
  header[7] = size // 세로
  header.writeUInt16LE(1, 10) // 색 평면
  header.writeUInt16LE(32, 12) // 픽셀당 비트
  header.writeUInt32LE(image.length, 14)
  header.writeUInt32LE(header.length, 18) // PNG가 시작하는 위치
  return Buffer.concat([header, image])
}

function save(path, buffer, label) {
  writeFileSync(new URL(`../${path}`, import.meta.url), buffer)
  console.log(`${path} ${label}, ${buffer.length} bytes`)
}

save('app/apple-icon.png', png(180), '180x180')
save('app/favicon.ico', ico(48, png(48)), '48x48')
