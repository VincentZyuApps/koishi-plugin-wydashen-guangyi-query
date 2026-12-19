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
 * 生成光翼查询结果的合并转发消息
 */
export function generateWingForward(
  roleId: string,
  wingBuffs: WingData[],
  wingTagMap: readonly WingMapItem[],
  wingMapManager?: any,
  onMessageBlockDebug?: (preview: string) => void,
  logoBase64?: string,
): string {
  // 处理光翼数据
  const processedWings = processWingData(wingBuffs, wingTagMap)
  const stats = calcWingStats(processedWings)
  const kindGroups = groupWingsByKind(processedWings)

  // 未收集（与分组统计口径一致）
  const uncollectedWings = kindGroups.reduce((sum, group) => sum + group.stats.uncollected, 0)

  let messages = ''

  // Helper to add a message block with author
  const addMessageBlock = (authorId: string | undefined, authorName: string, content: string) => {
    messages += `
      <message>
        <author ${authorId ? `id="${authorId}"` : ``} name="${authorName}"/>
        ${content}
      </message>`
  }

  // 第一条消息：基本信息和统计
  addMessageBlock(
    undefined,
    '✨🌟 光翼查询基本信息 🌟✨',
    [
      logoBase64 ? `<img src="data:image/png;base64,${logoBase64}"/>` : '',
      `⏰ 当前时间: \t ${new Date().toLocaleString('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}`,
      `========= 📊 查询信息 📊 =========`,
      `🆔 角色ID: \t ${roleId}`,
      `🔢 总光翼数: \t ${stats.total}`,
      `✅ 已收集: \t ${stats.collected}`,
      `📦 已存放: \t ${stats.deposited}`,
      `🔒 未兑换: \t ${stats.notRedeemed}`,
      `❌ 未收集: \t ${uncollectedWings}`,
      `========= 🗺️🔥 分组进度 🔥🗺️ =========`,
      ...kindGroups.map(group => `${group.emoji} ${group.label}: \t ${formatKindSummary(group)}`)
    ].join('\n')
  )

  // 为每个分组、每个分类生成消息
  for (const group of kindGroups) {
    for (const [category, wings] of group.categories) {
      const categoryCollected = wings.filter(w => w.collected).length
      const categoryTotal = wings.length

      const catrgoryOverview = [
          `━━━━━ ${group.emoji} ${group.label} · 🏷️ ${category} ━━━━━`,
          `🔢 总数: ${categoryTotal} | ✅ 已收集: ${categoryCollected}`,
          `📊 收集进度: ${((categoryCollected / categoryTotal) * 100).toFixed(1)}%`,
          `\n`
        ].join('\n')

      // 将当前分类的光翼分批，每50个一条消息
      const batchSize = 50
      for (let i = 0; i < wings.length; i += batchSize) {
        const batch = wings.slice(i, i + batchSize)
        const batchNumber = Math.floor(i / batchSize) + 1
        const totalBatches = Math.ceil(wings.length / batchSize)

        const batchContent = batch.map((wing, idx) => {
          const isSpirit = wing.name.startsWith('s_')
          let statusIcon: string
          let statusText: string

          if (wing.collected) {
            statusIcon = '✅已收集'
            statusText = '✨已收集'
          } else if (wing.isFromAPI && isSpirit) {
            statusIcon = '📦已存放'
            statusText = '📦已存放'
          } else if (!wing.isFromAPI && isSpirit) {
            statusIcon = '🔒未兑换'
            statusText = '🔒未兑换'
          } else {
            statusIcon = '❌未收集'
            statusText = '❌未收集'
          }

          const subCategoryDisplay = wing.subCategory ? ` 📍[${wing.subCategory}]` : ''
          const spiritName = isSpirit && wingMapManager?.getSpiritName(wing.name)
            ? ` (👤${wingMapManager.getSpiritName(wing.name)})`
            : !isSpirit ? ' (🗺️地图)' : ''

          return `${i + idx + 1}. [${statusIcon}] ${wing.name}${spiritName}${subCategoryDisplay}`
        }).join('\n')

        const authorName = totalBatches > 1
          ? `${group.emoji} ${group.label} · ${category} (${batchNumber}/${totalBatches})`
          : `${group.emoji} ${group.label} · ${category}`

        addMessageBlock(
          undefined,
          authorName,
          catrgoryOverview + batchContent
        )
        onMessageBlockDebug?.((catrgoryOverview + batchContent).slice(0, 100))
      }
    }
  }

  // 最后一条消息：总结
  addMessageBlock(
    undefined,
    '🎉✨ 查询完成 ✨🎉',
    [
      `━━━━━━━━━━━━━━━━━━━━━`,
      `✅ 查询结果已生成！`,
      `💪 继续加油收集光翼吧！🌟`,
      ``,
      `📖 提示说明：`,
      `✅ 已收集 - 光翼在斗篷上`,
      `📦 已存放 - 永久翼已拿到但未装备`,
      `🔒 未兑换 - 永久翼未兑换`,
      `❌ 未收集 - 地图光翼未解锁`,
      `🗺️ 地图翼只有「已收集 / 未收集」两种状态`,
      '',
      formatWingFooter('forward'),
    ].join('\n')
  )

  // 返回完整的合并转发消息
  return `<message forward>\n${messages}\n</message>`
}
