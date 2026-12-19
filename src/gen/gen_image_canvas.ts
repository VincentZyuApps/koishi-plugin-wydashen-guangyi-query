import { createCanvas, GlobalFonts, SKRSContext2D, Canvas, Image, loadImage } from '@napi-rs/canvas'
import { existsSync, readFileSync } from 'fs'
import { resolve } from 'path'
import { processWingData, groupWingsByKind, calcWingStats, WingDisplayData, WingData, WingMapItem, WingKindGroup, createFontLoadError, formatWingFooter } from '../utils'

export interface CanvasRenderOptions {
  darkMode?: boolean
  width?: number
  scale?: number
  separateByCategory?: boolean
  showPortalIcons?: boolean
  portalIconsPath?: string
  fontPath?: string
  emojiFontPath?: string
  imageType?: 'png' | 'jpeg'
  quality?: number
  onInfo?: (message: string) => void
}

const themes = {
  light: {
    bg: '#f5f7fa',
    surface: '#ffffff',
    surfaceAlt: '#f0f2f5',
    text: '#1a1a1a',
    textSecondary: '#5a5a5a',
    textMuted: '#8a8a8a',
    title: '#4a5dc9',
    border: '#e0e3e8',
    shadow: 'rgba(0, 0, 0, 0.06)',
    collected: { bg: '#e8f4ff', border: '#409eff', text: '#1a6bcc' },
    deposited: { bg: '#fff4e6', border: '#e6a23c', text: '#b06b18' },
    notRedeemed: { bg: '#f2f2f2', border: '#909399', text: '#606266' },
    uncollected: { bg: '#ffffff', border: '#dcdfe6', text: '#909399' },
    categoryHeader: '#eef1f6',
    kindHeader: '#e8eefc',
    kindMapAccent: '#2b7fb8',
    kindPermanentAccent: '#7b4fc9',
    kindUnknownAccent: '#7a7f8a',
  },
  dark: {
    bg: '#141417',
    surface: '#1e1e22',
    surfaceAlt: '#252529',
    text: '#f0f0f5',
    textSecondary: '#b4b4be',
    textMuted: '#787882',
    title: '#64b5ff',
    border: '#2f2f35',
    shadow: 'rgba(0, 0, 0, 0.25)',
    collected: { bg: '#1a2f4a', border: '#64b5ff', text: '#9bcfff' },
    deposited: { bg: '#3d2a18', border: '#ffb74d', text: '#ffcc80' },
    notRedeemed: { bg: '#2a2a2e', border: '#8c8c96', text: '#9e9ea8' },
    uncollected: { bg: '#1e1e22', border: '#3c3c41', text: '#6a6a72' },
    categoryHeader: '#1f2430',
    kindHeader: '#202a40',
    kindMapAccent: '#64b5ff',
    kindPermanentAccent: '#c39bff',
    kindUnknownAccent: '#a0a4ae',
  },
}

type Theme = typeof themes.light

const MAX_CARDS_PER_ROW = 5
const MIN_CARD_WIDTH = 160
const GAP_X = 8
const GAP_Y = 8
const CARD_H = 90
const HEADER_H = 182
const KIND_HEADER_H = 64
const KIND_HEADER_GAP = 10
const KIND_SECTION_GAP = 18
const CATEGORY_HEADER_H = 42
const CATEGORY_HEADER_GAP = 10
const CATEGORY_SECTION_GAP = 16
const FLAT_GRID_PADDING = 10
const KIND_SUMMARY_GAP = 12
const KIND_SUMMARY_TITLE_H = 24
const KIND_SUMMARY_LINE_H = 20
const KIND_SUMMARY_PAD_TOP = 12
const KIND_SUMMARY_PAD_X = 16
const KIND_SUMMARY_BAR_H = 6
const KIND_SUMMARY_CARD_H = KIND_SUMMARY_PAD_TOP * 2 + KIND_SUMMARY_TITLE_H + KIND_SUMMARY_LINE_H
  + 10 + KIND_SUMMARY_BAR_H

const portalIconMap: Record<string, string> = {
  '晨岛': 'chendao.png',
  '云野': 'yunye.png',
  '雨林': 'yulin.png',
  '霞谷': 'xiagu.png',
  '暮土': 'mutu.png',
  '禁阁': 'jinge.png',
}

const statusConfig: Record<string, { emoji: string; label: string; symbol: string }> = {
  'collected': { emoji: '✨', label: '已收集', symbol: '✓' },
  'deposited': { emoji: '📦', label: '已存放', symbol: '◐' },
  'not-redeemed': { emoji: '🔒', label: '未兑换', symbol: '⊗' },
  'uncollected': { emoji: '❓', label: '未收集', symbol: '✗' },
}

function getStatus(wing: WingDisplayData): keyof typeof statusConfig {
  const isSpirit = wing.name.startsWith('s_')
  if (wing.collected) return 'collected'
  if (wing.isFromAPI && isSpirit) return 'deposited'
  if (!wing.isFromAPI && isSpirit) return 'not-redeemed'
  return 'uncollected'
}

let fontRegistered = false

function registerFonts(fontPath: string, emojiFontPath?: string, onInfo?: (message: string) => void) {
  if (fontRegistered) return
  if (fontPath && !existsSync(fontPath)) {
    throw createFontLoadError('Canvas', fontPath, '文件不存在')
  }
  if (fontPath) {
    try {
      GlobalFonts.registerFromPath(fontPath, 'LXGWWenKai')
    } catch (error) {
      throw createFontLoadError('Canvas', fontPath, `无法注册主字体: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
  if (emojiFontPath && !existsSync(emojiFontPath)) {
    throw createFontLoadError('Canvas', emojiFontPath, '文件不存在', 'Emoji 字体')
  }
  if (emojiFontPath) {
    try {
      GlobalFonts.registerFromPath(emojiFontPath, 'Segoe UI Emoji')
    } catch (error) {
      throw createFontLoadError('Canvas', emojiFontPath, `无法注册 Emoji 字体: ${error instanceof Error ? error.message : String(error)}`, 'Emoji 字体')
    }
  }
  fontRegistered = true
}

function setFont(ctx: SKRSContext2D, size: number, weight: number, italic = false) {
  ctx.font = `${italic ? 'italic ' : ''}${weight === 900 ? '900' : weight === 700 ? '700' : '400'} ${size}px LXGWWenKai, "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif`
}

function measureText(ctx: SKRSContext2D, text: string) {
  return ctx.measureText(text).width
}

// 超出卡片宽度时截断并加省略号，避免长光翼名溢出到相邻卡片
function fitText(ctx: SKRSContext2D, text: string, maxWidth: number) {
  if (measureText(ctx, text) <= maxWidth) return text
  const ellipsis = '…'
  const ellipsisW = measureText(ctx, ellipsis)
  if (ellipsisW > maxWidth) return ''
  let lo = 0
  let hi = text.length
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2)
    if (measureText(ctx, text.slice(0, mid)) + ellipsisW <= maxWidth) lo = mid
    else hi = mid - 1
  }
  return lo > 0 ? text.slice(0, lo) + ellipsis : ellipsis
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '')
  const bigint = parseInt(clean, 16)
  const r = (bigint >> 16) & 255
  const g = (bigint >> 8) & 255
  const b = bigint & 255
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

function roundRect(ctx: SKRSContext2D, x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.lineTo(x + w - radius, y)
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius)
  ctx.lineTo(x + w, y + h - radius)
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h)
  ctx.lineTo(x + radius, y + h)
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius)
  ctx.lineTo(x, y + radius)
  ctx.quadraticCurveTo(x, y, x + radius, y)
  ctx.closePath()
}

function fillRoundRect(ctx: SKRSContext2D, x: number, y: number, w: number, h: number, r: number, color: string) {
  ctx.fillStyle = color
  roundRect(ctx, x, y, w, h, r)
  ctx.fill()
}

function strokeRoundRect(ctx: SKRSContext2D, x: number, y: number, w: number, h: number, r: number, color: string, width: number) {
  ctx.strokeStyle = color
  ctx.lineWidth = width
  roundRect(ctx, x, y, w, h, r)
  ctx.stroke()
}

function drawText(ctx: SKRSContext2D, text: string, x: number, y: number, color: string, size: number, weight: number, align: CanvasTextAlign = 'left', baseline: CanvasTextBaseline = 'alphabetic', italic = false) {
  setFont(ctx, size, weight, italic)
  ctx.fillStyle = color
  ctx.textAlign = align
  ctx.textBaseline = baseline
  ctx.fillText(text, x, y)
}

function drawShadowRoundRect(ctx: SKRSContext2D, x: number, y: number, w: number, h: number, r: number, fill: string, stroke: string, shadowColor: string) {
  ctx.save()
  ctx.shadowColor = shadowColor
  ctx.shadowBlur = 8
  ctx.shadowOffsetX = 0
  ctx.shadowOffsetY = 2
  fillRoundRect(ctx, x, y, w, h, r, fill)
  ctx.restore()
  strokeRoundRect(ctx, x, y, w, h, r, stroke, 1.5)
}

function drawCard(ctx: SKRSContext2D, wing: WingDisplayData, t: Theme, dark: boolean, x: number, y: number, w: number, h: number, getSpiritName: (name: string) => string | undefined) {
  const status = getStatus(wing)
  const cfg = statusConfig[status]
  const style = status === 'collected' ? t.collected : status === 'deposited' ? t.deposited : status === 'not-redeemed' ? t.notRedeemed : t.uncollected
  const opacity = status === 'collected' ? 1 : status === 'deposited' ? 0.9 : status === 'not-redeemed' ? 0.85 : 0.75

  ctx.save()
  ctx.globalAlpha = opacity
  drawShadowRoundRect(ctx, x, y, w, h, 10, style.bg, style.border, t.shadow)
  ctx.restore()

  const cx = x + w / 2
  const padding = 5

  // line1: Status badge
  const badgeText = `${cfg.emoji} ${cfg.label} ${cfg.symbol}`
  setFont(ctx, 16, 700)
  const badgeW = measureText(ctx, badgeText) + 18
  const badgeH = 24
  const badgeX = cx - badgeW / 2
  const badgeY = y + padding
  fillRoundRect(ctx, badgeX, badgeY, badgeW, badgeH, 9, hexToRgba(style.text, 0.08))
  drawText(ctx, badgeText, cx, badgeY + 18, style.text, 16, 700, 'center')

  // line2: Wing name (English)
  setFont(ctx, 15, 600)
  drawText(ctx, fitText(ctx, wing.name, w - 12), cx, y + 43, t.text, 15, 600, 'center')

  // line3: Spirit / map label
  const isSpirit = wing.name.startsWith('s_')
  const spiritName = getSpiritName(wing.name)
  const label = isSpirit ? (spiritName ? `【👻${spiritName}】` : '【❓暂时不知道】') : '【🗺️地图光翼】'
  setFont(ctx, 16, 700)
  drawText(ctx, fitText(ctx, label, w - 12), cx, y + 64, t.textSecondary, 16, 700, 'center', 'alphabetic', true)

  // line4: Category + subcategory (same line, different sizes: ratio ~1:0.618)
  const catColor = t.title
  const tagY = y + h - 6.7
  setFont(ctx, 16, 700)
  const catW = ctx.measureText(wing.category).width
  const subLabel = wing.subCategory ? ` · ${wing.subCategory}` : ''
  let subW = 0
  if (subLabel) {
    setFont(ctx, 10, 600, true)
    subW = ctx.measureText(subLabel).width
  }
  const tagStartX = cx - (catW + subW) / 2
  drawText(ctx, wing.category, tagStartX, tagY, catColor, 16, 700)
  if (subLabel) {
    drawText(ctx, subLabel, tagStartX + catW, tagY, catColor, 10, 600, 'left', 'alphabetic', true)
  }
}

function drawStatsBar(ctx: SKRSContext2D, t: Theme, x: number, y: number, w: number, stats: { label: string; value: number }[]) {
  const gap = 10
  const itemW = (w - gap * (stats.length - 1)) / stats.length
  const labelSize = stats.length > 4 ? 13 : 14

  stats.forEach((s, i) => {
    const ix = x + i * (itemW + gap)
    drawShadowRoundRect(ctx, ix, y, itemW, 70, 10, t.surface, t.border, t.shadow)

    drawText(ctx, s.label, ix + itemW / 2, y + 26, t.textSecondary, labelSize, 600, 'center')
    drawText(ctx, String(s.value), ix + itemW / 2, y + 54, t.title, 28, 800, 'center')
  })
}

function drawHeader(ctx: SKRSContext2D, t: Theme, x: number, y: number, w: number, roleId: string, stats: { label: string; value: number }[]) {
  drawShadowRoundRect(ctx, x, y, w, HEADER_H, 14, t.surface, t.border, t.shadow)

  // 给左右两个符号各留 56px，窄画布也完整显示标题。
  const title = '网易国服 Sky 光遇光翼查询'
  const maxTitleSize = 48
  setFont(ctx, maxTitleSize, 700)
  const titleSize = Math.floor(maxTitleSize * Math.min(1, (w - 112) / measureText(ctx, title)))
  const iconSize = Math.min(36, titleSize + 2)
  drawText(ctx, '🔒', x + 34, y + 35, t.title, iconSize, 400, 'center', 'middle')
  drawText(ctx, title, x + w / 2, y + 35, t.title, titleSize, 700, 'center', 'middle')
  drawText(ctx, '✨', x + w - 34, y + 35, t.title, iconSize, 400, 'center', 'middle')
  drawText(ctx, `角色 ID  ${roleId}`, x + w / 2, y + 75, t.textSecondary, 16, 400, 'center', 'middle')
  drawStatsBar(ctx, t, x + 16, y + 96, w - 32, stats)
}

function drawCategoryHeader(
  ctx: SKRSContext2D,
  t: Theme,
  dark: boolean,
  x: number,
  y: number,
  w: number,
  category: string,
  count: number,
  collected: number,
  portalIcon?: Image,
  onInfo?: (message: string) => void,
) {
  const h = 42
  fillRoundRect(ctx, x, y, w, h, 10, t.categoryHeader)
  strokeRoundRect(ctx, x, y, w, h, 10, t.border, 1)

  const labelX = x + 14
  drawText(ctx, `🏷️ ${category}`, labelX, y + 27, t.title, 18, 900)

  if (portalIcon) {
    try {
      setFont(ctx, 18, 900)
      const iconH = 22
      const iconW = (portalIcon.width / portalIcon.height) * iconH
      const labelW = ctx.measureText(`🏷️ ${category}`).width
      ctx.drawImage(portalIcon, labelX + labelW + 8, y + (h - iconH) / 2, iconW, iconH)
    } catch (error) {
      onInfo?.(`⚠️ Canvas 分类标题右侧 portal 图标绘制失败：${error instanceof Error ? error.message : String(error)}`)
    }
  }

  const pct = ((collected / count) * 100).toFixed(1)
  drawText(ctx, `总数: ${count} | 已收集: ${collected} | 进度: ${pct}%`, x + w - 14, y + 27, t.textSecondary, 16, 600, 'right')

  return h
}

function cardsPerRowFor(gridW: number): number {
  const cols = Math.floor((gridW + GAP_X) / (MIN_CARD_WIDTH + GAP_X))
  return Math.max(2, Math.min(MAX_CARDS_PER_ROW, cols))
}

function drawCardGrid(ctx: SKRSContext2D, wings: WingDisplayData[], t: Theme, dark: boolean, x: number, y: number, w: number, cardsPerRow: number, getSpiritName: (name: string) => string | undefined) {
  const cardW = (w - (cardsPerRow - 1) * GAP_X) / cardsPerRow

  wings.forEach((wing, i) => {
    const row = Math.floor(i / cardsPerRow)
    const col = i % cardsPerRow
    const cx = x + col * (cardW + GAP_X)
    const cy = y + row * (CARD_H + GAP_Y)
    drawCard(ctx, wing, t, dark, cx, cy, cardW, CARD_H, getSpiritName)
  })

  return Math.ceil(wings.length / cardsPerRow) * (CARD_H + GAP_Y) - GAP_Y
}

function gridHeight(count: number, cardsPerRow: number): number {
  if (count <= 0) return 0
  return Math.ceil(count / cardsPerRow) * (CARD_H + GAP_Y) - GAP_Y
}

function kindAccentOf(kind: WingKindGroup['kind'], t: Theme): string {
  if (kind === 'map') return t.kindMapAccent
  if (kind === 'permanent') return t.kindPermanentAccent
  return t.kindUnknownAccent
}

function formatKindHeaderStats(group: WingKindGroup): string {
  const s = group.stats
  const pct = s.progress.toFixed(1)
  if (group.kind === 'map') {
    return `总数: ${s.total} | 已收集: ${s.collected} | 未收集: ${s.uncollected} | 进度: ${pct}%`
  }
  if (group.kind === 'permanent') {
    return `总数: ${s.total} | 已收集: ${s.collected} | 已存放: ${s.deposited} | 未兑换: ${s.notRedeemed} | 进度: ${pct}%`
  }
  return `总数: ${s.total} | 已收集: ${s.collected} | 进度: ${pct}%`
}

interface KindSummaryLayout {
  cols: number
  cardW: number
  fontSize: number
  cards: { group: WingKindGroup; text: string }[]
  height: number
}

function formatKindSummarySegments(group: WingKindGroup): string[] {
  const s = group.stats
  const pct = s.progress.toFixed(1)
  if (group.kind === 'map') {
    return [`已收集 ${s.collected}/${s.total}`, `未收集 ${s.uncollected}`, `进度 ${pct}%`]
  }
  if (group.kind === 'permanent') {
    return [`已收集 ${s.collected}/${s.total}`, `已存放 ${s.deposited}`, `未兑换 ${s.notRedeemed}`, `进度 ${pct}%`]
  }
  return [`已收集 ${s.collected}/${s.total}`, `进度 ${pct}%`]
}

function computeKindSummaryLayout(ctx: SKRSContext2D, groups: WingKindGroup[], width: number): KindSummaryLayout {
  const cards = groups.map(group => ({ group, text: formatKindSummarySegments(group).join(' · ') }))
  // 按实际字宽选择列数，避免永久翼的进度单独落到下一行。
  const maxSize = 15
  setFont(ctx, maxSize, 700)
  const textW = Math.max(1, ...cards.map(card => measureText(ctx, card.text)))
  const halfW = (width - KIND_SUMMARY_GAP) / 2
  const cols = groups.length > 1 && halfW - 2 * KIND_SUMMARY_PAD_X >= textW * 13 / maxSize ? 2 : 1
  const cardW = cols === 2 ? halfW : width
  const fontSize = Math.floor(maxSize * Math.min(1, (cardW - 2 * KIND_SUMMARY_PAD_X) / textW))
  const rows = Math.ceil(cards.length / cols)
  const height = rows * KIND_SUMMARY_CARD_H + Math.max(0, rows - 1) * KIND_SUMMARY_GAP
  return { cols, cardW, fontSize, cards, height }
}

function drawKindSummary(ctx: SKRSContext2D, t: Theme, layout: KindSummaryLayout, x: number, y: number) {
  const { cols, cardW, cards, fontSize } = layout
  const barW = cardW - 2 * KIND_SUMMARY_PAD_X
  cards.forEach(({ group, text }, i) => {
    const cardX = x + (i % cols) * (cardW + KIND_SUMMARY_GAP)
    const cardY = y + Math.floor(i / cols) * (KIND_SUMMARY_CARD_H + KIND_SUMMARY_GAP)
    const left = cardX + KIND_SUMMARY_PAD_X
    const top = cardY + KIND_SUMMARY_PAD_TOP
    const accent = kindAccentOf(group.kind, t)
    drawShadowRoundRect(ctx, cardX, cardY, cardW, KIND_SUMMARY_CARD_H, 12, t.surface, hexToRgba(accent, 0.45), t.shadow)
    drawText(ctx, `${group.emoji} ${group.label}`, left, top + 18, accent, 18, 900)
    drawText(ctx, text, left, top + KIND_SUMMARY_TITLE_H + 16, t.textSecondary, fontSize, 700)

    const barY = cardY + KIND_SUMMARY_CARD_H - KIND_SUMMARY_PAD_TOP - KIND_SUMMARY_BAR_H
    const filled = barW * group.stats.progress / 100
    fillRoundRect(ctx, left, barY, barW, KIND_SUMMARY_BAR_H, KIND_SUMMARY_BAR_H / 2, hexToRgba(accent, 0.18))
    if (filled > 0) fillRoundRect(ctx, left, barY, filled, KIND_SUMMARY_BAR_H, KIND_SUMMARY_BAR_H / 2, accent)
  })
}

function drawKindHeader(
  ctx: SKRSContext2D,
  t: Theme,
  group: WingKindGroup,
  x: number,
  y: number,
  w: number,
) {
  const h = KIND_HEADER_H
  const accent = kindAccentOf(group.kind, t)
  fillRoundRect(ctx, x, y, w, h, 12, t.kindHeader)
  strokeRoundRect(ctx, x, y, w, h, 12, accent, 1.5)
  fillRoundRect(ctx, x + 12, y + 12, 6, h - 24, 3, accent)

  drawText(ctx, `${group.emoji} ${group.label}`, x + 28, y + 27, accent, 22, 900)

  const statsText = formatKindHeaderStats(group)
  const maxTextW = Math.max(80, w - 56)
  let statsSize = 14
  for (const size of [14, 13, 12, 11, 10]) {
    setFont(ctx, size, 700)
    statsSize = size
    if (measureText(ctx, statsText) <= maxTextW) break
  }
  drawText(ctx, statsText, x + 28, y + 51, t.textSecondary, statsSize, 700)

  return h
}

interface KindLayout {
  group: WingKindGroup
  bodyH: number
  height: number
}

function computeKindLayouts(groups: WingKindGroup[], separateByCategory: boolean, cardsPerRow: number): KindLayout[] {
  return groups.map(group => {
    let bodyH = 0
    if (separateByCategory) {
      group.categories.forEach(([, wings], idx) => {
        const sectionH = CATEGORY_HEADER_H + CATEGORY_HEADER_GAP + gridHeight(wings.length, cardsPerRow)
        bodyH += sectionH + (idx > 0 ? CATEGORY_SECTION_GAP : 0)
      })
    } else {
      const total = group.categories.reduce((sum, [, wings]) => sum + wings.length, 0)
      bodyH = gridHeight(total, cardsPerRow) + FLAT_GRID_PADDING * 2
    }
    return {
      group,
      bodyH,
      height: KIND_HEADER_H + KIND_HEADER_GAP + bodyH,
    }
  })
}

async function drawKindSection(
  ctx: SKRSContext2D,
  t: Theme,
  dark: boolean,
  x: number,
  y: number,
  w: number,
  layout: KindLayout,
  separateByCategory: boolean,
  cardsPerRow: number,
  showPortalIcons: boolean,
  portalIconsPath: string,
  getSpiritName: (name: string) => string | undefined,
  onInfo?: (message: string) => void,
): Promise<number> {
  const { group } = layout
  drawKindHeader(ctx, t, group, x, y, w)
  const bodyY = y + KIND_HEADER_H + KIND_HEADER_GAP

  if (separateByCategory) {
    let catY = bodyY
    for (let i = 0; i < group.categories.length; i++) {
      const [category, wings] = group.categories[i]
      const collected = wings.filter(w => w.collected).length
      let portalIcon: Image | undefined

      if (showPortalIcons && portalIconsPath && portalIconMap[category]) {
        const iconPath = resolve(portalIconsPath, portalIconMap[category])
        if (existsSync(iconPath)) {
          try {
            portalIcon = await loadImage(readFileSync(iconPath))
          } catch {
            portalIcon = undefined
          }
        }
      }

      drawCategoryHeader(ctx, t, dark, x, catY, w, category, wings.length, collected, portalIcon, onInfo)
      drawCardGrid(ctx, wings, t, dark, x, catY + CATEGORY_HEADER_H + CATEGORY_HEADER_GAP, w, cardsPerRow, getSpiritName)
      catY += CATEGORY_HEADER_H + CATEGORY_HEADER_GAP + gridHeight(wings.length, cardsPerRow)
      if (i < group.categories.length - 1) catY += CATEGORY_SECTION_GAP
    }
  } else {
    drawShadowRoundRect(ctx, x, bodyY, w, layout.bodyH, 14, t.surface, t.border, t.shadow)
    const flatWings = group.categories.flatMap(([, wings]) => wings)
    drawCardGrid(
      ctx,
      flatWings,
      t,
      dark,
      x + FLAT_GRID_PADDING,
      bodyY + FLAT_GRID_PADDING,
      w - FLAT_GRID_PADDING * 2,
      cardsPerRow,
      getSpiritName,
    )
  }

  return layout.height
}

export async function renderWingCanvas(
  roleId: string,
  wingBuffs: WingData[],
  wingTagMap: readonly WingMapItem[],
  getSpiritName: (name: string) => string | undefined,
  options: CanvasRenderOptions = {}
): Promise<Buffer> {
  const {
    darkMode = true,
    width = 910,
    scale = 2,
    separateByCategory = true,
    showPortalIcons = true,
    portalIconsPath = '',
    fontPath = '',
    emojiFontPath = '',
    imageType = 'png',
    quality = 90,
    onInfo,
  } = options

  registerFonts(fontPath, emojiFontPath, onInfo)

  const t = darkMode ? themes.dark : themes.light
  const processedWings = processWingData(wingBuffs, wingTagMap)
  const stats = calcWingStats(processedWings)
  const kindGroups = groupWingsByKind(processedWings)
  const uncollectedWings = kindGroups.reduce((sum, group) => sum + group.stats.uncollected, 0)

  const padding = 20
  const innerW = width - padding * 2
  const cardsPerRow = cardsPerRowFor(innerW)
  const kindLayouts = computeKindLayouts(kindGroups, separateByCategory, cardsPerRow)
  const measureCtx = createCanvas(1, 1).getContext('2d')
  const kindSummaryLayout = computeKindSummaryLayout(measureCtx, kindGroups, innerW)

  const headerGap = 16
  const summaryBlockH = kindSummaryLayout.height > 0 ? kindSummaryLayout.height + headerGap : 0

  let contentH = 0
  kindLayouts.forEach((layout, idx) => {
    contentH += layout.height + (idx > 0 ? KIND_SECTION_GAP : 0)
  })

  const footerLines = formatWingFooter('canvas').split('\n')
  const footerPadding = 16
  const footerLineH = 21
  const footerH = footerLines.length * footerLineH + 2 * footerPadding
  const height = padding + HEADER_H + headerGap + summaryBlockH + contentH + footerH

  const canvas: Canvas = createCanvas(Math.round(width * scale), Math.round(height * scale))
  const ctx = canvas.getContext('2d')
  ctx.scale(scale, scale)

  // Background
  ctx.fillStyle = t.bg
  ctx.fillRect(0, 0, width, height)

  // Header
  drawHeader(ctx, t, padding, padding, innerW, roleId, [
    { label: '总光翼数', value: stats.total },
    { label: '已收集', value: stats.collected },
    { label: '已存放', value: stats.deposited },
    { label: '未兑换', value: stats.notRedeemed },
    { label: '未收集', value: uncollectedWings },
  ])

  const summaryY = padding + HEADER_H + headerGap
  if (kindSummaryLayout.height > 0) {
    drawKindSummary(ctx, t, kindSummaryLayout, padding, summaryY)
  }

  // Content: 先绘制「地图翼 → 永久翼 → 未分类」分组头，再按 separateByCategory 绘制分类头/卡片
  let currentY = summaryY + summaryBlockH

  for (const layout of kindLayouts) {
    await drawKindSection(
      ctx,
      t,
      darkMode,
      padding,
      currentY,
      innerW,
      layout,
      separateByCategory,
      cardsPerRow,
      showPortalIcons,
      portalIconsPath,
      getSpiritName,
      onInfo,
    )
    currentY += layout.height + KIND_SECTION_GAP
  }

  setFont(ctx, 16, 400)
  const footerWidth = Math.max(...footerLines.map(line => measureText(ctx, line)))
  const footerSize = 16 * Math.min(1, innerW / footerWidth)
  footerLines.forEach((line, index) => {
    const y = height - footerH + footerPadding + (index + 0.5) * footerLineH
    drawText(ctx, line, width / 2, y, t.textSecondary, footerSize, 400, 'center', 'middle')
  })

  if (imageType === 'jpeg') {
    return canvas.toBuffer('image/jpeg', quality)
  }
  return canvas.toBuffer('image/png')
}
