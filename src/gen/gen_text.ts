import { DEFAULT_TEXT_MAX_LENGTH } from '../const'
import { WingMapItem, processWingData, WingData, calcWingStats, groupWingsByKind, WingKindGroup, formatWingFooter } from '../utils'

function formatKindSummary(group: WingKindGroup): string {
  const s = group.stats
  const progress = s.progress.toFixed(1)
  if (group.kind === 'map') {
    return `已收集 ${s.collected}/${s.total} | 未收集 ${s.uncollected} | 进度 ${progress}%`
  }
  if (group.kind === 'permanent') {
    return `已收集 ${s.collected}/${s.total} | 已存放 ${s.deposited} | 未兑换 ${s.notRedeemed} | 进度 ${progress}%`
  }
  return `已收集 ${s.collected}/${s.total} | 进度 ${progress}%`
}

/**
 * 生成光翼查询结果的文本
 */
export function generateWingText(
  roleId: string,
  wingBuffs: WingData[],
  wingTagMap: readonly WingMapItem[],
  wingMapManager?: any,
  maxLength = DEFAULT_TEXT_MAX_LENGTH,
  warning = '',
): string {
  // 处理光翼数据
  const processedWings = processWingData(wingBuffs, wingTagMap)
  const stats = calcWingStats(processedWings)
  const kindGroups = groupWingsByKind(processedWings)

  // 未收集（与分组统计口径一致）
  const uncollectedWings = kindGroups.reduce((sum, group) => sum + group.stats.uncollected, 0)

  let output = ''

  // 头部信息
  output += `===== ✨🌟 网易国服sky光遇光翼查询 🌟✨ =====\n`
  output += `⏰ 当前时间 (Current Time): ${new Date().toLocaleString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}\n`
  output += `🆔 角色ID (Role ID): ${roleId}\n\n`

  // 统计信息
  output += `----- 📊📈 统计信息 (Statistics) 📈📊 -----\n`
  output += `🔢 总光翼数 (Total Wings): \t${stats.total}\n`
  output += `✅ 已收集 (Collected): \t\t${stats.collected}\n`
  output += `📦 已存放 (Deposited): \t\t${stats.deposited}\n`
  output += `🔒 未兑换 (Not Redeemed): \t${stats.notRedeemed}\n`
  output += `❌ 未收集 (Uncollected): \t\t${uncollectedWings}\n`

  // 分组概览放在明细前，优先保留统计。
  output += `\n----- 🗺️🔥 分组进度 (Group Progress) -----\n`
  for (const group of kindGroups) {
    output += `${group.emoji} ${group.label}: \t${formatKindSummary(group)}\n`
  }
  const overviewEnd = output.length - 1

  // 按「地图翼 → 永久翼 → 未分类」分组输出，组内保留原分类顺序
  let categoryIndex = 1
  for (const group of kindGroups) {
    output += `\n══════ ${group.emoji} ${group.label}（${formatKindSummary(group)}）══════\n`

    for (const [category, wings] of group.categories) {
      output += `\n━━━━━ ${categoryIndex}. 🏷️ ${category} (${wings.length}个光翼) ━━━━━\n`

      wings.forEach((wing, idx) => {
        const isSpirit = wing.name.startsWith('s_')
        let statusIcon: string
        let statusText: string

        if (wing.collected) {
          statusIcon = '✅'
          statusText = '✨已收集✨'
        } else if (wing.isFromAPI && isSpirit) {
          statusIcon = '📦'
          statusText = '📦已存放'
        } else if (!wing.isFromAPI && isSpirit) {
          statusIcon = '🔒'
          statusText = '🔒未兑换'
        } else {
          statusIcon = '❌'
          statusText = '❌未收集'
        }

        const subCategoryDisplay = wing.subCategory ? ` 📍[${wing.subCategory}]` : ''
        const spiritName = isSpirit && wingMapManager?.getSpiritName(wing.name)
          ? ` 👤(${wingMapManager.getSpiritName(wing.name)})`
          : !isSpirit ? ' 🗺️(地图光翼)' : ''

        output += `  ${idx + 1}. [${statusIcon}] ${wing.name}${spiritName}${subCategoryDisplay} - ${statusText}\n`
      })

      categoryIndex++
    }
  }

  output += `\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n`
  output += `🎉✨ 查询完成！继续加油收集光翼吧！💪🌟✨🎉`

  const footer = `\n\n${formatWingFooter('text')}`
  const space = maxLength - footer.length
  if (warning.length + output.length <= space) return warning + output + footer
  if (output.length <= space) return output + footer

  // 先为署名和省略提示留位。极小上限下优先显示收集进度。
  const omission = (count: number) => `\n\n……（中间省略 ${count} 字）……\n\n`
  const budget = space - omission(output.length).length
  const lastLine = output.length - output.lastIndexOf('\n') - 1
  if (budget < overviewEnd + lastLine) {
    const ending = '\n……' + footer
    // 在 100 字下限附近，优先保留收集比例和完整的两行署名。
    const progress = `${stats.collected}/${stats.total}`
    let summary = [`已收集 ${progress} 翼`, progress].find(line => line.length + ending.length <= maxLength) ?? ''
    for (const line of [
      `角色 ID ${roleId}`,
      `已存放 ${stats.deposited} | 未兑换 ${stats.notRedeemed} | 未收集 ${uncollectedWings}`,
      ...kindGroups.map(group => `${group.label}  ${formatKindSummary(group)}`),
    ]) {
      if (summary.length + 1 + line.length + ending.length <= maxLength) summary += '\n' + line
    }
    return summary + ending
  }

  // 按完整行保留首尾，避免截断光翼 ID 或 emoji。开头多留一些空间给统计。
  const prefix = budget >= warning.length + overviewEnd + lastLine ? warning : ''
  const available = budget - prefix.length
  const headLimit = Math.min(available - lastLine, Math.max(overviewEnd, Math.floor(available * 0.6)))
  const head = output.slice(0, output.lastIndexOf('\n', headLimit)).trimEnd()
  const tailStart = output.indexOf('\n', output.length - (available - head.length) - 1) + 1
  const tail = output.slice(tailStart).replace(/^\n+/, '')
  return prefix + head + omission(output.length - head.length - tail.length) + tail + footer
}
