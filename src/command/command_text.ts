import { Context, h } from 'koishi'
import type { Config } from '../config'
import { generateWingText } from '../gen/gen_text'
import { logInfo } from '../logger'
import { getSharedTransparentLogoPathByBaseDir, type WingMapManager } from '../utils'
import fs from 'fs'

export function registerTextCommand(ctx: Context, config: Config, wingMapManager: WingMapManager) {
  const imageCommands = [
    config.enableImagePptrCommand ? config.pptrCommandName : '',
    config.enableCanvasCommand ? config.canvasCommandName : '',
  ].filter(Boolean)
  const lengthWarning = imageCommands.length
    ? `⚠️ 提示：内容有可能超出聊天平台长度限制，建议使用出图指令：${imageCommands.join(' / ')}\n`
    : '⚠️ 提示：内容有可能超出聊天平台长度限制。\n'

  ctx.command(config.textCommandName + ' <skyPlayerId:string>')
    .alias('aqgt')
    .alias('awa_query_guangyi_text')
    .action ( async ( {session}, skyPlayerId ) => {
      if (!skyPlayerId) {
        await session.send(`${h.quote(session.messageId)}请提供光遇角色ID，用法: 查询光翼-text <角色ID>`)
        return;
      }

      const waitTipMsgIdArr = await session.send(`${h.quote(session.messageId)}✨正在查询，请稍候...`);

      try {
        const backendUrl = config.backendUrl || 'http://bluerosion.vincentzyu233.cn:51024'
        const apiUrl = `${backendUrl}/queryGuangyi?id=${skyPlayerId}`

        logInfo(ctx, config, '', `文字模式正在请求光翼数据: ${apiUrl}`)

        const response = await ctx.http.get(apiUrl)

        if (!response.success) {
          await session.send(`${h.quote(session.messageId)}查询失败: ${response.result || '未知错误'}`)
          return;
        }

        const responseData = response.data
        if (!responseData || !responseData.result) {
          await session.send(`${h.quote(session.messageId)}获取数据格式错误`)
          return;
        }

        let wingData
        try {
          wingData = JSON.parse(responseData.result)
        } catch (e) {
          logInfo(ctx, config, `❌ 文字模式光翼数据解析失败: ${e}`)
          await session.send(`${h.quote(session.messageId)}光翼数据解析失败`)
          return;
        }

        if (!wingData.wing_buffs || !Array.isArray(wingData.wing_buffs)) {
          await session.send(`${h.quote(session.messageId)}光翼数据格式错误`)
          return;
        }

        logInfo(ctx, config, '', `文字模式已获取光翼数据: skyPlayerId=${skyPlayerId}, count=${wingData.wing_buffs.length}`)

        let logoSegment = ''
        if (config.showLogo) {
          try {
            const logoPath = getSharedTransparentLogoPathByBaseDir(ctx.baseDir, config.assetRootPathSegments)
            if (fs.existsSync(logoPath)) {
              logoSegment = h.image(`data:image/png;base64,${fs.readFileSync(logoPath).toString('base64')}`) + '\n'
            }
          } catch (error) {
            logInfo(ctx, config, `⚠️ 文字模式 Logo 读取失败，跳过发送：${error instanceof Error ? error.message : String(error)}`)
          }
        }

        // 引用和图片不计入文字长度，图片后的换行计一个字符。
        const textResult = generateWingText(
          skyPlayerId, wingData.wing_buffs, wingMapManager.getWingMap(), wingMapManager,
          config.textMaxLength - (logoSegment ? 1 : 0), lengthWarning,
        )
        await session.send(`${h.quote(session.messageId)}${logoSegment}${textResult}`);
        return;
      } catch (error) {
        logInfo(ctx, config, `❌ 文字模式查询光翼失败: ${error}`)

        if (error instanceof Error && error.message.includes('404')) {
          await session.send(`${h.quote(session.messageId)}角色ID ${skyPlayerId} 未找到，请检查ID是否正确`);
          return;
        }

        await session.send(`${h.quote(session.messageId)}查询失败: ${error instanceof Error ? error.message : String(error)}`);
        return;
      } finally {
        await session.bot.deleteMessage(session.channelId, waitTipMsgIdArr[0]);
      }
    })
}
