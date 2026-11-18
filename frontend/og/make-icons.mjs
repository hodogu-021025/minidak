// 아이콘 파일을 만든다. og/icon.html(주황 바탕에 흰 글자 "미")을 크롬으로 512×512로 캡처하고,
// 작은 크기는 그 이미지를 줄여서 만든다. 크기마다 따로 캡처하면 글꼴이 오기 전에 찍혀 빈 사각형이 된 적이 있다.
// - app/icon.png (512×512): 브라우저 탭과 즐겨찾기
// - app/apple-icon.png (180×180): 아이폰 홈 화면
// - app/favicon.ico (48×48): /favicon.ico를 직접 찾는 브라우저와 수집기
//
// 사용법: node og/make-icons.mjs   (frontend 폴더에서, 인터넷 연결 필요: 글꼴을 Google Fonts에서 받는다)
// 크롬을 못 찾으면 CHROME_PATH 환경 변수에 실행 파일 경로를 넣는다.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { deflateSync, inflateSync } from 'node:zlib'

const here = fileURLToPath(new URL('.', import.meta.url))
const appDir = fileURLToPath(new URL('../app/', import.meta.url))

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
  ]
  const found = candidates.find((path) => path && existsSync(path))
  if (!found) throw new Error('크롬을 찾지 못했다. CHROME_PATH에 실행 파일 경로를 넣는다.')
  return found
}

/** og/icon.html을 size×size로 캡처한 PNG. 글꼴이 늦게 와서 글자가 비면 기다리는 시간을 늘려 다시 찍는다. */
function render(chrome, size, workDir) {
  for (const budget of [4000, 8000, 15000]) {
    const png = capture(chrome, size, workDir, budget)
    if (!isBlank(decode(png))) return png
  }
  throw new Error('글자가 그려지지 않았다. 인터넷 연결(Google Fonts)을 확인한다.')
}

function capture(chrome, size, workDir, budget) {
  const out = join(workDir, `icon-${size}-${budget}.png`)
  execFileSync(chrome, [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--force-device-scale-factor=1',
    `--user-data-dir=${join(workDir, 'profile')}`,
    // 글꼴을 받을 시간을 준다. icon.html은 글꼴이 오기 전에는 글자를 그리지 않는다(display=block).
    `--virtual-time-budget=${budget}`,
    `--window-size=${size},${size}`,
    `--screenshot=${out}`,
    pathToFileURL(join(here, 'icon.html')).href,
  ], { stdio: 'ignore' })
  return readFileSync(out)
}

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

/** 크롬이 저장한 PNG(8비트 RGB 또는 RGBA)를 픽셀 배열(RGBA)로 푼다. */
function decode(png) {
  const width = png.readUInt32BE(16)
  const height = png.readUInt32BE(20)
  const depth = png[24]
  const colorType = png[25]
  const interlace = png[28]
  if (depth !== 8 || ![2, 6].includes(colorType) || interlace !== 0) {
    throw new Error(`지원하지 않는 PNG: 깊이 ${depth}, 색 종류 ${colorType}, 인터레이스 ${interlace}`)
  }
  const channels = colorType === 6 ? 4 : 3
  const idat = []
  for (let offset = 8; offset < png.length; ) {
    const length = png.readUInt32BE(offset)
    const type = png.toString('ascii', offset + 4, offset + 8)
    if (type === 'IDAT') idat.push(png.subarray(offset + 8, offset + 8 + length))
    offset += 12 + length
  }
  const raw = inflateSync(Buffer.concat(idat))
  const stride = width * channels
  const pixels = Buffer.alloc(width * height * 4)
  let previous = Buffer.alloc(stride)
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)]
    const line = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)))
    for (let x = 0; x < stride; x++) {
      const left = x >= channels ? line[x - channels] : 0
      const up = previous[x]
      const upLeft = x >= channels ? previous[x - channels] : 0
      let add = 0
      if (filter === 1) add = left
      else if (filter === 2) add = up
      else if (filter === 3) add = (left + up) >> 1
      else if (filter === 4) {
        const p = left + up - upLeft
        const [pa, pb, pc] = [Math.abs(p - left), Math.abs(p - up), Math.abs(p - upLeft)]
        add = pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft
      }
      line[x] = (line[x] + add) & 0xff
    }
    for (let x = 0; x < width; x++) {
      const at = (y * width + x) * 4
      for (let c = 0; c < 3; c++) pixels[at + c] = line[x * channels + c]
      pixels[at + 3] = channels === 4 ? line[x * channels + 3] : 255
    }
    previous = line
  }
  return { width, height, pixels }
}

/** 모든 픽셀이 같은 색이면 글자가 그려지지 않은 것이다. */
function isBlank({ pixels }) {
  for (let i = 4; i < pixels.length; i += 4) {
    if (pixels.readUInt32BE(i) !== pixels.readUInt32BE(0)) return false
  }
  return true
}

/** 넓이 평균으로 줄인다. 큰 이미지의 픽셀이 작은 픽셀에 겹치는 넓이만큼 섞는다. */
function resize(image, size) {
  const { width, pixels } = image
  const scale = width / size
  const out = Buffer.alloc(size * size * 4)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const sum = [0, 0, 0, 0]
      let weight = 0
      for (let sy = Math.floor(y * scale); sy < Math.ceil((y + 1) * scale); sy++) {
        const wy = Math.min(sy + 1, (y + 1) * scale) - Math.max(sy, y * scale)
        for (let sx = Math.floor(x * scale); sx < Math.ceil((x + 1) * scale); sx++) {
          const wx = Math.min(sx + 1, (x + 1) * scale) - Math.max(sx, x * scale)
          const w = wx * wy
          const at = (sy * width + sx) * 4
          for (let c = 0; c < 4; c++) sum[c] += pixels[at + c] * w
          weight += w
        }
      }
      for (let c = 0; c < 4; c++) out[(y * size + x) * 4 + c] = Math.round(sum[c] / weight)
    }
  }
  return { width: size, height: size, pixels: out }
}

/**
 * 픽셀 배열을 RGBA PNG로 만든다.
 * ICO 안에 넣는 PNG는 RGBA여야 한다(Next.js 빌드가 RGB면 거절한다).
 */
function encode({ width, height, pixels }) {
  const out = Buffer.alloc(height * (1 + width * 4))
  for (let y = 0; y < height; y++) pixels.copy(out, y * (1 + width * 4) + 1, y * width * 4, (y + 1) * width * 4)
  const header = Buffer.alloc(13)
  header.writeUInt32BE(width, 0)
  header.writeUInt32BE(height, 4)
  header[8] = 8
  header[9] = 6 // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(out, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

/** PNG 하나를 담은 ICO. 머리 6바이트, 항목 16바이트, 그 뒤에 PNG. */
function ico(size, image) {
  const header = Buffer.alloc(6 + 16)
  header.writeUInt16LE(1, 2) // 종류: 아이콘
  header.writeUInt16LE(1, 4) // 그림 수
  header[6] = size
  header[7] = size
  header.writeUInt16LE(1, 10) // 색 평면
  header.writeUInt16LE(32, 12) // 픽셀당 비트
  header.writeUInt32LE(image.length, 14)
  header.writeUInt32LE(header.length, 18) // PNG가 시작하는 위치
  return Buffer.concat([header, image])
}

function save(name, buffer) {
  writeFileSync(join(appDir, name), buffer)
  console.log(`app/${name}, ${buffer.length} bytes`)
}

const chrome = findChrome()
const workDir = mkdtempSync(join(tmpdir(), 'minidak-icons-'))
try {
  const large = decode(render(chrome, 512, workDir))
  save('icon.png', encode(large))
  save('apple-icon.png', encode(resize(large, 180)))
  save('favicon.ico', ico(48, encode(resize(large, 48))))
} finally {
  rmSync(workDir, { recursive: true, force: true })
}
