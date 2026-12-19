import { Context } from 'koishi'
import {} from 'koishi-plugin-puppeteer'
import { WingMapItem, processWingData, WingDisplayData, WingData, createFontLoadError, calcWingStats, groupWingsByKind, WingKindGroup, formatWingFooter } from '../utils'
import fs from 'fs'

/**
 * 生成单个光翼卡片的 HTML
 */
function generateWingCardHtml(wing: WingDisplayData, wingMapManager?: any): string {
  const isSpirit = wing.name.startsWith('s_')
  
  let statusClass: string
  let statusText: string
  let icon: string
  let statusIcon: string
  
  if (wing.collected) {
    // 已收集（在斗篷上）
    statusClass = 'collected'
    statusText = '已收集'
    icon = '✨'
    statusIcon = '✓'
  } else if (wing.isFromAPI && isSpirit) {
    // 已存放（不在斗篷上）- API返回了但未collected的永久翼
    statusClass = 'deposited'
    statusText = '已存放'
    icon = '📦'
    statusIcon = '◐'
  } else if (!wing.isFromAPI && isSpirit) {
    // 未兑换（永久翼未拿到）- API没返回的永久翼
    statusClass = 'not-redeemed'
    statusText = '未兑换'
    icon = '🔒'
    statusIcon = '⊗'
  } else {
    // 未收集（地图光翼未解锁）- API没返回的地图光翼
    statusClass = 'uncollected'
    statusText = '未收集'
    icon = '❓'
    statusIcon = '✗'
  }
  
  return `
    <div class="wing-card ${statusClass}">
      <div class="wing-icon-status">
        <span class="icon">${icon}</span>
        <span class="status-text">${statusText}</span>
        <span class="status-icon">${statusIcon}</span>
      </div>
      <div class="wing-name">
        ${wing.name}
        ${wing.name.startsWith('s_') && wingMapManager?.getSpiritName(wing.name)
          ? `<span class="map-wl-or-spirit-name">【👻${wingMapManager.getSpiritName(wing.name)}】</span>`
          : !wing.name.startsWith('s_') ? `<span class="map-wl-or-spirit-name">【🗺️地图光翼】</span>` : '<span class="unknown-name">【❓暂时不知道】</span>'}
      </div>
      <div class="wing-tags"><span class="wing-category">${wing.category}</span>${wing.subCategory ? ` <span class="wing-subcategory">(${wing.subCategory})</span>` : ''}</div>
    </div>
  `
}

/**
 * 生成光翼查询结果的 HTML
 */
function generateWingHtml(
  roleId: string, wings: WingDisplayData[],
  bgBase64?: string, bgOffset?: number, wingMapManager?: any,
  separateByCategory: boolean = false, containerWidth: number = 1300, viewportWidth: number = 1500,
  showPortalIcons: boolean = false, portalIconsPath: string = '', fontBase64: string = '',
  logoBase64: string = ''
): string {
  // 按「地图翼 → 永久翼 → 未分类」分组
  const kindGroups = groupWingsByKind(wings)

  const formatKindSummaryHtml = (group: WingKindGroup): string => {
    const { collected, total, deposited, notRedeemed, uncollected } = group.stats
    const items = [`<span>已收集 <b>${collected}/${total}</b></span>`]
    if (group.kind === 'map') {
      items.push(`<span>未收集 <b>${uncollected}</b></span>`)
    } else if (group.kind === 'permanent') {
      items.push(`<span>已存放 <b>${deposited}</b></span>`, `<span>未兑换 <b>${notRedeemed}</b></span>`)
    }
    items.push(`<span>进度 <b>${group.stats.progress.toFixed(1)}%</b></span>`)
    return items.join('')
  }

  const formatKindHeaderStats = (group: WingKindGroup): string => {
    const s = group.stats
    const progress = s.progress.toFixed(1)
    if (group.kind === 'map') {
      return `总数: ${s.total} | 已收集: ${s.collected} | 未收集: ${s.uncollected} | 进度: ${progress}%`
    }
    if (group.kind === 'permanent') {
      return `总数: ${s.total} | 已收集: ${s.collected} | 已存放: ${s.deposited} | 未兑换: ${s.notRedeemed} | 进度: ${progress}%`
    }
    return `总数: ${s.total} | 已收集: ${s.collected} | 进度: ${progress}%`
  }

  const iconMap: {[key: string]: string} = {
    '晨岛': 'chendao.png',
    '云野': 'yunye.png',
    '雨林': 'yulin.png',
    '霞谷': 'xiagu.png',
    '暮土': 'mutu.png',
    '禁阁': 'jinge.png'
  }

  const buildCategoryHtml = (category: string, categoryWings: WingDisplayData[]): string => {
    const categoryCollected = categoryWings.filter(w => w.collected).length
    const categoryTotal = categoryWings.length

    let iconHtml = ''
    if (showPortalIcons && portalIconsPath) {
      if (iconMap[category]) {
        const iconPath = `${portalIconsPath}/${iconMap[category]}`
        if (fs.existsSync(iconPath)) {
          try {
            const iconBuf = fs.readFileSync(iconPath)
            const iconB64 = iconBuf.toString('base64')
            iconHtml = `<img src="data:image/png;base64,${iconB64}" class="portal-icon" />`
          } catch (e) {
            // ignore error
          }
        }
      }
    }

    let html = `
      <div class="category-header">
        <div class="category-title">🏷️ ${category} ${iconHtml}</div>
        <div class="category-stats">总数: ${categoryTotal} | 已收集: ${categoryCollected} | 进度: ${((categoryCollected / categoryTotal) * 100).toFixed(1)}%</div>
      </div>
    `
    categoryWings.forEach((wing) => {
      html += generateWingCardHtml(wing, wingMapManager)
    })
    return html
  }

  const kindSummaryHtml = kindGroups.map(group => `
      <div class="kind-summary-item kind-${group.kind}">
        <div class="kind-summary-title">${group.emoji} ${group.label}</div>
        <div class="kind-summary-stats">${formatKindSummaryHtml(group)}</div>
        <div class="progress"><span style="width: ${group.stats.progress}%"></span></div>
      </div>
  `).join('')

  const wingsHtml = kindGroups.map(group => {
    const bodyHtml = separateByCategory
      ? group.categories.map(([category, categoryWings]) => buildCategoryHtml(category, categoryWings)).join('')
      : group.categories.flatMap(([, categoryWings]) => categoryWings)
          .map(wing => generateWingCardHtml(wing, wingMapManager)).join('')

    return `
      <div class="kind-section kind-${group.kind}">
        <div class="kind-header">
          <div class="kind-title">${group.emoji} ${group.label}</div>
          <div class="kind-stats">${formatKindHeaderStats(group)}</div>
        </div>
        <div class="wings-grid">
          ${bodyHtml}
        </div>
      </div>
    `
  }).join('')

  const {
    total: totalWings,
    collected: collectedWings,
    deposited: depositedWings,
    notRedeemed: notRedeemedWings
  } = calcWingStats(wings)
  const uncollectedWings = kindGroups.reduce((sum, group) => sum + group.stats.uncollected, 0)

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <style>
    ${fontBase64 ? `@font-face { font-family: 'CustomFont'; src: url('data:font/truetype;base64,${fontBase64}'); }` : ''}
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }
    
    body {
      width: ${viewportWidth}px;
      height: auto;
      min-height: 600px;
      ${bgBase64 
        ? `background: linear-gradient(135deg, rgba(102, 126, 234, 0.3) 0%, rgba(118, 75, 162, 0.3) 100%), 
                       url(data:image/webp;base64,${bgBase64});
           background-size: auto 100%;
           background-position: ${bgOffset}% center;
           background-repeat: no-repeat;`
        : `background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);`
      }
      font-family: ${fontBase64 ? "'CustomFont', " : ''}-apple-system, BlinkMacSystemFont, "Segoe UI", "Helvetica Neue", sans-serif;
      padding: 20px;
      color: #333;
      line-height: 1.2;
    }
    
    /* 标题按实际容器宽度缩放，左右等宽，避免 Logo 把标题挤到第二行。 */
    .container {
      container-type: inline-size;
      max-width: ${containerWidth}px;
      margin: 0 auto;
      background: rgba(240, 247, 255, 0.76);
      backdrop-filter: blur(20px);
      border-radius: 24px;
      padding: min(20px, 2vw);
      box-shadow: 0 8px 32px rgba(31, 50, 115, 0.22);
      border: 1px solid rgba(255, 255, 255, 0.5);
    }

    .header,
    .kind-summary-item {
      container-type: inline-size;
      border-radius: 18px;
      background: rgba(255, 255, 255, 0.9);
      box-shadow: 0 4px 14px rgba(27, 65, 126, 0.09);
    }

    .header {
      overflow: hidden;
      margin-bottom: 14px;
    }

    .title-row {
      display: grid;
      grid-template-columns: min(10cqw, 96px) minmax(0, 1fr) min(10cqw, 96px);
      align-items: center;
      gap: 1cqw;
      padding: min(2.3cqw, 26px) min(2.8cqw, 32px);
      background: radial-gradient(ellipse at 100% 0%, #fff5dd, transparent 37%),
                  linear-gradient(115deg, #f8fcff, #eaf3ff 66%, #f4f4ff);
    }

    .header-logo {
      width: 100%;
      aspect-ratio: 1;
      object-fit: contain;
    }

    .title-text {
      grid-column: 2;
      text-align: center;
    }

    .title {
      color: #253f83;
      font-size: min(5.4cqw, 60px);
      font-weight: 700;
      line-height: 1.25;
      white-space: nowrap;
    }

    .title-star {
      align-self: start;
      margin-top: 0.06em;
      font-size: min(6.5cqw, 72px);
      text-align: center;
      line-height: 1;
    }

    .role-id {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 0.65em;
      margin-top: 0.3em;
      color: #536c95;
      font-size: min(2.35cqw, 26px);
      line-height: 1.35;
      overflow-wrap: anywhere;
    }

    .role-id::before, .role-id::after {
      content: '';
      width: 3.5em;
      height: 1px;
      background: linear-gradient(to right, transparent, #a9bfe1);
    }

    .role-id::after {
      transform: rotate(180deg);
    }

    .stats {
      display: grid;
      grid-template-columns: repeat(5, minmax(0, 1fr));
      padding: min(2.2cqw, 26px) 0;
      text-align: center;
    }

    .stat-item + .stat-item {
      border-left: 1px solid #d7e3f2;
    }

    .stat-label {
      color: #455a78;
      font-size: min(2.5cqw, 26px);
      font-weight: 600;
    }

    .stat-value {
      color: #253f83;
      margin-top: 0.15em;
      font-size: min(5.5cqw, 60px);
      font-weight: 700;
      line-height: 1;
    }

    .stat-item.collected .stat-value { color: #1679b8; }
    .stat-item.deposited .stat-value { color: #af691e; }
    .stat-item.not-redeemed .stat-value { color: #7451bb; }
    .stat-item.uncollected .stat-value { color: #596c87; }

    .wing-kind-summary {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 350px), 1fr));
      gap: 14px;
      margin-bottom: 14px;
    }

    .kind-summary-item {
      --accent: #556b89;
      --track: #e6edf5;
      padding: 14px 16px;
    }

    .kind-summary-item.kind-map {
      --accent: #1776b6;
      --track: #daeefb;
    }

    .kind-summary-item.kind-permanent {
      --accent: #7146be;
      --track: #ebe4fa;
    }

    .kind-summary-title {
      color: var(--accent);
      font-size: min(26px, 6.5cqw);
      font-weight: 700;
    }

    .progress {
      height: 6px;
      margin-top: 11px;
      background: var(--track);
      border-radius: 6px;
    }

    .progress > span {
      display: block;
      height: 100%;
      background: var(--accent);
      border-radius: inherit;
    }

    .kind-summary-stats {
      display: flex;
      align-items: center;
      margin-top: 6px;
      white-space: nowrap;
      color: #40546e;
      font-size: min(19px, 4.15cqw);
      font-weight: 600;
      line-height: 1.3;
    }

    .kind-summary-stats span + span::before {
      content: '·';
      margin: 0 0.2em;
      color: #8190a8;
    }

    .kind-summary-stats b {
      color: var(--accent);
    }

    .wings-container {
      background: rgba(255, 255, 255, 0.13);
      backdrop-filter: blur(10px);
      -webkit-backdrop-filter: blur(10px);
      border-radius: 15px;
      padding: 20px;
      box-shadow: 0 4px 16px rgba(31, 38, 135, 0.15);
      border: 1px solid rgba(255, 255, 255, 0.3);
    }
    
    .kind-section {
      margin-bottom: 18px;
    }
    
    .kind-section:last-child {
      margin-bottom: 0;
    }
    
    .kind-header {
      container-type: inline-size;
      background: linear-gradient(135deg, rgba(43, 127, 184, 0.16), rgba(102, 126, 234, 0.16));
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      border-radius: 12px;
      padding: 9px 20px;
      margin-bottom: 10px;
      border: 2px solid rgba(43, 127, 184, 0.45);
      box-shadow: 0 2px 10px rgba(43, 127, 184, 0.15);
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px 12px;
    }

    @container (max-width: 690px) {
      .kind-header {
        flex-direction: column;
        align-items: flex-start;
      }
    }
    
    .kind-section.kind-permanent .kind-header {
      background: linear-gradient(135deg, rgba(123, 79, 201, 0.16), rgba(156, 39, 176, 0.12));
      border-color: rgba(123, 79, 201, 0.45);
    }
    
    .kind-section.kind-unknown .kind-header {
      background: linear-gradient(135deg, rgba(120, 124, 134, 0.15), rgba(150, 154, 164, 0.12));
      border-color: rgba(120, 124, 134, 0.4);
    }
    
    .kind-title {
      flex: none;
      font-size: clamp(24px, 3.9cqw, 32px);
      font-weight: 900;
      color: #2b7fb8;
      text-shadow: 
        -2px -2px 0 #fff,
        2px -2px 0 #fff,
        -2px 2px 0 #fff,
        2px 2px 0 #fff,
        0 0 12px rgba(255, 255, 255, 0.9),
        0 3px 15px rgba(43, 127, 184, 0.4);
      display: flex;
      align-items: center;
    }
    
    .kind-section.kind-permanent .kind-title {
      color: #6a3bd6;
      text-shadow: 
        -2px -2px 0 #fff,
        2px -2px 0 #fff,
        -2px 2px 0 #fff,
        2px 2px 0 #fff,
        0 0 12px rgba(255, 255, 255, 0.9),
        0 3px 15px rgba(106, 59, 214, 0.4);
    }
    
    .kind-section.kind-unknown .kind-title {
      color: #5a5f6a;
    }
    
    .kind-stats {
      min-width: 0;
      max-width: 100%;
      white-space: nowrap;
      font-size: min(20px, 3.1cqw);
      font-weight: 800;
      color: #2c3e50;
      text-shadow: 
        -1px -1px 0 #fff,
        1px -1px 0 #fff,
        -1px 1px 0 #fff,
        1px 1px 0 #fff,
        0 0 8px rgba(255, 255, 255, 0.9);
    }
    
    .wings-grid {
      display: grid;
      grid-template-columns: repeat(5, minmax(0, 1fr));
      gap: 4px 4px;
      padding: 6px 0;
    }
    
    .category-header {
      grid-column: 1 / -1;
      background: linear-gradient(135deg, rgba(102, 126, 234, 0.13), rgba(118, 75, 162, 0.13));
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      border-radius: 10px;
      padding: 5px 20px;
      margin: -1px 0 -1px 0;
      border: 2px solid rgba(102, 126, 234, 0.4);
      box-shadow: 0 2px 10px rgba(102, 126, 234, 0.15);
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    
    .category-title {
      font-size: 36px;
      font-weight: 900;
      color: #4a5dc9;
      text-shadow: 
        -2px -2px 0 #fff,
        2px -2px 0 #fff,
        -2px 2px 0 #fff,
        2px 2px 0 #fff,
        0 0 12px rgba(255, 255, 255, 0.9),
        0 3px 15px rgba(74, 93, 201, 0.5);
      display: flex;
      align-items: center;
    }

    .portal-icon {
      height: 40px;
      margin-left: 20px;
      margin-right: 0;
      filter: drop-shadow(0 2px 4px rgba(0,0,0,0.2));
    }
    
    .category-stats {
      font-size: 23px;
      color: #5a3a7d;
      font-weight: 700;
      letter-spacing: 0.5px;
      text-shadow: 
        -1px -1px 0 #fff,
        1px -1px 0 #fff,
        -1px 1px 0 #fff,
        1px 1px 0 #fff,
        0 0 8px rgba(255, 255, 255, 0.9);
    }
    
    .wing-card {
      background: rgba(255, 255, 255, 0.13);
      backdrop-filter: blur(5px);
      -webkit-backdrop-filter: blur(5px);
      border-radius: 8px;
      padding: 6px 5px;
      text-align: center;
      border: 2px solid rgba(102, 126, 234, 0.2);
      transition: all 0.3s cubic-bezier(0.25, 0.8, 0.25, 1);
      cursor: pointer;
      display: flex;
      flex-direction: column;
      justify-content: flex-start;
      gap: 3px;
      min-height: 105px;
      line-height: 1.2;
      width: 100%;
      overflow: hidden;
    }
    
    .wing-card.collected {
      background: linear-gradient(135deg, rgba(102, 126, 234, 0.15), rgba(118, 75, 162, 0.15));
      border-color: rgba(102, 126, 234, 0.5);
      box-shadow: 1px 4px 13px rgba(102, 126, 234, 0.45);
    }
    
    .wing-card.deposited {
      background: linear-gradient(135deg, rgba(255, 165, 0, 0.12), rgba(255, 140, 0, 0.12));
      border-color: rgba(255, 165, 0, 0.4);
      box-shadow: 0 2px 10px rgba(255, 165, 0, 0.15);
      opacity: 0.6;
    }
    
    .wing-card.not-redeemed {
      background: linear-gradient(135deg, rgba(156, 39, 176, 0.1), rgba(123, 31, 162, 0.1));
      border-color: rgba(156, 39, 176, 0.35);
      box-shadow: 0 1px 8px rgba(156, 39, 176, 0.12);
      opacity: 0.5;
    }
    
    .wing-card.uncollected {
      background: rgba(255, 255, 255, 0.3);
      border-color: rgba(200, 200, 200, 0.3);
      opacity: 0.4;
    }
    
    .wing-card:hover {
      transform: translateY(-5px);
      box-shadow: 0 8px 25px rgba(102, 126, 234, 0.3);
    }
    
    .wing-icon-status {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      margin-bottom: 3px;
      padding: 4px;
      border-radius: 6px;
      background: rgba(255, 255, 255, 0.13);
      backdrop-filter: blur(3px);
      -webkit-backdrop-filter: blur(3px);
    }
    
    .wing-icon-status .icon {
      font-size: 26px;
      line-height: 1;
      filter: drop-shadow(0 2px 4px rgba(0,0,0,0.1));
    }
    
    .wing-icon-status .status-icon {
      font-size: 18px;
      font-weight: bold;
      line-height: 1;
    }
    
    .wing-icon-status .status-text {
      font-size: 25px;
      font-weight: 800;
      line-height: 1;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      text-shadow: 
        -1px -1px 0 #fff,
        1px -1px 0 #fff,
        -1px 1px 0 #fff,
        1px 1px 0 #fff,
        0 0 6px rgba(255, 255, 255, 0.9);
    }
    
    .wing-card.collected .wing-icon-status {
      color: #4a5dc9;
      background: rgba(102, 126, 234, 0.1);
    }
    
    .wing-card.uncollected .wing-icon-status {
      color: #555;
      background: rgba(150, 150, 150, 0.08);
    }
    
    .wing-name {
      font-size: 14px;
      font-weight: 600;
      color: #1a2332;
      margin-bottom: 0;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      flex: 1;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-direction: column;
      gap: 4px;
      line-height: 1.3;
      text-shadow: 
        -1px -1px 0 #fff,
        1px -1px 0 #fff,
        -1px 1px 0 #fff,
        1px 1px 0 #fff,
        0 0 6px rgba(255, 255, 255, 0.9),
        0 2px 8px rgba(0, 0, 0, 0.2);
      font-family: ${fontBase64 ? "'CustomFont', " : ''}'PingFang SC', 'Microsoft YaHei', sans-serif;
    }

    .map-wl-or-spirit-name {
      font-size: 21px;
      color: #5a3a7d;
      font-weight: 700;
      font-style: italic;
      text-shadow: 
        -1px -1px 0 #fff,
        1px -1px 0 #fff,
        -1px 1px 0 #fff,
        1px 1px 0 #fff,
        0 0 6px rgba(255, 255, 255, 0.9);
    }

    .unknown-name {
      font-size: 21px;
      color: #000000;
      font-weight: 700;
      font-style: italic;
      text-shadow: 
        -1px -1px 0 #fff,
        1px -1px 0 #fff,
        -1px 1px 0 #fff,
        1px 1px 0 #fff,
        0 0 6px rgba(255, 255, 255, 0.9);
    }
    
    .wing-tags {
      margin-bottom: 3px;
      line-height: 1.2;
    }

    .wing-category {
      font-size: 19px;
      color: #4a5dc9;
      font-weight: 900;
      letter-spacing: 1px;
      text-shadow:
        -2px -2px 0 #fff,
        2px -2px 0 #fff,
        -2px 2px 0 #fff,
        2px 2px 0 #fff,
        0 0 10px rgba(255, 255, 255, 0.9),
        0 2px 12px rgba(74, 93, 201, 0.4);
    }

    .wing-subcategory {
      font-size: 12px;
      color: #5a3a7d;
      font-weight: 700;
      font-style: italic;
      text-shadow:
        -1px -1px 0 #fff,
        1px -1px 0 #fff,
        -1px 1px 0 #fff,
        1px 1px 0 #fff,
        0 0 8px rgba(255, 255, 255, 0.9);
    }
    
    .wing-deposited {
      font-size: 18px;
      color: #ff6b6b;
      font-weight: 700;
      margin-top: 3px;
      line-height: 1;
      padding: 3px 8px;
      background: rgba(255, 107, 107, 0.1);
      border-radius: 4px;
      display: inline-block;
    }
    
    .query-footer {
      margin-top: 16px;
      color: #425a7d;
      text-align: center;
      font-size: min(2.9cqw, 20px);
      line-height: 1.3;
      white-space: pre;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="title-row">
        ${logoBase64 ? `<img class="header-logo" alt="" src="data:image/png;base64,${logoBase64}" />` : ''}
        <div class="title-text">
          <h1 class="title">网易国服 Sky 光遇光翼查询</h1>
          <div class="role-id">角色 ID　${String(roleId).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')}</div>
        </div>
        <span class="title-star">✨</span>
      </div>
      <div class="stats">
        <div class="stat-item">
          <div class="stat-label">总光翼数</div>
          <div class="stat-value">${totalWings}</div>
        </div>
        <div class="stat-item collected">
          <div class="stat-label">已收集</div>
          <div class="stat-value">${collectedWings}</div>
        </div>
        <div class="stat-item deposited">
          <div class="stat-label">已存放</div>
          <div class="stat-value">${depositedWings}</div>
        </div>
        <div class="stat-item not-redeemed">
          <div class="stat-label">未兑换</div>
          <div class="stat-value">${notRedeemedWings}</div>
        </div>
        <div class="stat-item uncollected">
          <div class="stat-label">未收集</div>
          <div class="stat-value">${uncollectedWings}</div>
        </div>
      </div>
    </div>

    <div class="wing-kind-summary">
      ${kindSummaryHtml}
    </div>
    
    <div class="wings-container">
      ${wingsHtml}
    </div>
    <footer class="query-footer">${formatWingFooter('puppeteer')}</footer>
  </div>
</body>
</html>`
}

/**
 * 渲染光翼查询结果为图片
 */
export async function renderWingImage(
  ctx: Context,
  roleId: string,
  wingBuffs: WingData[],
  wingTagMap: readonly WingMapItem[],
  backgroundImagePath?: string,
  wingMapManager?: any,
  separateByCategory: boolean = false,
  containerWidth: number = 1300,
  viewportWidth: number = 1500,
  imageType: string = 'png',
  screenshotQuality: number = 80,
  showPortalIcons: boolean = false,
  portalIconsPath: string = '',
  fontPath: string = '',
  logoImagePath: string = '',
  onInfo?: (message: string) => void,
): Promise<string> {
  const browserPage = await ctx.puppeteer.page()
  
  try {
    // 处理光翼数据
    const processedWings = processWingData(wingBuffs, wingTagMap)
    
    // 读取背景图片并转换为 base64
    let bgBase64: string | undefined
    let bgOffset: number | undefined
    
    if (backgroundImagePath && fs.existsSync(backgroundImagePath)) {
      try {
        const bgBuffer = fs.readFileSync(backgroundImagePath)
        bgBase64 = bgBuffer.toString('base64')
        // 生成随机偏移量 (0-100)，用于在背景图中随机选择竖条位置
        bgOffset = Math.floor(Math.random() * 101)
      } catch (error) {
        onInfo?.(`⚠️ Puppeteer 背景图读取失败，将回退纯色背景：${error instanceof Error ? error.message : String(error)}`)
      }
    }

    let fontBase64 = ''
    if (fontPath) {
      try {
        fontBase64 = fs.readFileSync(fontPath).toString('base64')
      } catch (error) {
        throw createFontLoadError('Puppeteer', fontPath, `无法读取字体文件: ${error instanceof Error ? error.message : String(error)}`)
      }
    }

    let logoBase64 = ''
    if (logoImagePath && fs.existsSync(logoImagePath)) {
      try {
        logoBase64 = fs.readFileSync(logoImagePath).toString('base64')
      } catch (error) {
        onInfo?.(`⚠️ Puppeteer Logo 读取失败，跳过嵌入：${error instanceof Error ? error.message : String(error)}`)
      }
    }

    // 生成 HTML
    const htmlContent = generateWingHtml(roleId, processedWings, bgBase64, bgOffset, wingMapManager, separateByCategory, containerWidth, viewportWidth, showPortalIcons, portalIconsPath, fontBase64, logoBase64)
    
    // 设置视口
    await browserPage.setViewport({
      width: viewportWidth,
      height: 800,
      deviceScaleFactor: 1,
    })
    
    // 设置内容
    await browserPage.setContent(htmlContent)
    
    // 等待页面加载完成
    await browserPage.waitForSelector('body', { timeout: 10000 })
    
    // 字体替换会改变标题和卡片行高，等字形就绪后再量取长图高度。
    const contentHeight = await browserPage.evaluate(async () => {
      await document.fonts.ready
      // 自定义字体的字宽可能不同，超宽时只收小该行，避免截断数字。
      for (const row of document.querySelectorAll<HTMLElement>('.title, .kind-summary-stats, .kind-stats, .query-footer')) {
        if (row.clientWidth && row.scrollWidth > row.clientWidth) {
          const size = parseFloat(getComputedStyle(row).fontSize)
          row.style.fontSize = `${size * (row.clientWidth - 1) / row.scrollWidth}px`
        }
      }
      return document.documentElement.scrollHeight
    })

    // 重新设置视口以适应内容
    await browserPage.setViewport({
      width: viewportWidth,
      height: contentHeight,
      deviceScaleFactor: 1,
    })
    
    // 截图
    const screenshotOptions: any = {
      encoding: 'base64',
      type: imageType,
    }
    
    // PNG不支持quality参数，只有jpeg和webp支持
    if (imageType !== 'png') {
      screenshotOptions.quality = screenshotQuality
    }
    
    const screenshot = await browserPage.screenshot(screenshotOptions)
    
    return screenshot
  } catch (error) {
    onInfo?.(`❌ Puppeteer 渲染图片失败：${error instanceof Error ? error.message : String(error)}`)
    throw error
  } finally {
    await browserPage.close()
  }
}
