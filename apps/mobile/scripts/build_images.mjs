/**
 * Renders the app icons and the Google Play images. The two bars are the double line
 * below a total in accounting.
 *
 * Usage: node scripts/build_images.mjs
 */

import { chromium } from '@playwright/test'
import { readFile } from 'node:fs/promises'

const font = await readFile(
  new URL('../assets/fonts/AileronWide-BlackItalic.ttf', import.meta.url),
  'base64',
)

// The letter covers x 155 to 781 and y 192 to 668. The bars are equally wide. The
// center is at 468, 548.
const INK = '#0b1d5c'
const YELLOW = '#eaff3d'

/** `scale` is the drawing size relative to the icon size. */
const icon = ({ background, color, scale }) => `
<style>
  @font-face { font-family: Aileron; src: url(data:font/ttf;base64,${font}) }
  body { margin: 0; background: ${background} }
</style>
<svg viewBox="0 0 1024 1024" width="1024" height="1024">
  <g transform="translate(512 512) scale(${scale}) translate(-468 -548)" fill="${color}">
    <text x="500" y="668" font-family="Aileron" font-size="690" text-anchor="middle">A</text>
    <rect x="155" y="744" width="626" height="58" />
    <rect x="155" y="846" width="626" height="58" />
  </g>
</svg>`

const images = [
  // The App Store rejects transparent pixels.
  { file: 'icon', size: 1024, background: YELLOW, color: INK, scale: 0.98 },
  // Android can crop everything outside the central 66 percent.
  { file: 'adaptive-icon', size: 1024, background: 'transparent', color: INK, scale: 0.56 },
  { file: 'monochrome-icon', size: 1024, background: 'transparent', color: '#000', scale: 0.56 },
  { file: 'splash-icon', size: 1024, background: 'transparent', color: INK, scale: 1 },
  { file: 'favicon', size: 64, background: YELLOW, color: INK, scale: 0.98 },
]

const browser = await chromium.launch()
for (const { file, size, ...drawing } of images) {
  const page = await browser.newPage({
    viewport: { width: 1024, height: 1024 },
    deviceScaleFactor: 1,
  })
  await page.setContent(icon(drawing))
  await page.evaluate(() => document.fonts.ready)
  if (size !== 1024)
    await page.evaluate((width) => {
      document.querySelector('svg').setAttribute('width', width)
      document.querySelector('svg').setAttribute('height', width)
    }, size)
  await page.screenshot({
    path: new URL(`../assets/${file}.png`, import.meta.url).pathname,
    clip: { x: 0, y: 0, width: size, height: size },
    omitBackground: drawing.background === 'transparent',
  })
}

const store = (name) => new URL(`../store/${name}.png`, import.meta.url).pathname

const drawing = icon({ background: YELLOW, color: INK, scale: 0.98 })
const small = await browser.newPage({
  viewport: { width: 1024, height: 1024 },
  deviceScaleFactor: 0.5,
})
await small.setContent(drawing)
await small.evaluate(() => document.fonts.ready)
await small.screenshot({ path: store('google-play-icon') })

const feature = await browser.newPage({ viewport: { width: 1024, height: 500 } })
await feature.setContent(`
  ${drawing.replace('width="1024" height="1024"', 'width="400" height="400"')}
  <h1>Accountant Calculator</h1>
  <style>
    body { height: 500px; display: flex; align-items: center; gap: 10px; padding-left: 40px; box-sizing: border-box }
    h1 { margin: 0; color: ${INK}; font: 78px/1.05 Aileron }
  </style>`)
await feature.evaluate(() => document.fonts.ready)
await feature.screenshot({ path: store('google-play-feature') })
await browser.close()
