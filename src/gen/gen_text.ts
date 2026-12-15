import { WingMapItem, processWingData, WingData, calcWingStats, groupWingsByKind, WingKindGroup } from '../utils'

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
  wingMapManager?: any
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

  // 分组概览（放在正文前，避免被 textMaxLength 截断）
  output += `\n----- 🗺️🔥 分组进度 (Group Progress) -----\n`
  for (const group of kindGroups) {
    output += `${group.emoji} ${group.label}: \t${formatKindSummary(group)}\n`
  }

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

  return output
}
