<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/image/logo/logo-dark.png">
    <img width="160" height="160" src="assets/image/logo/logo-light.png" alt="koishi-plugin-wydashen-guangyi-query logo">
  </picture>
</p>

![koishi-plugin-wydashen-guangyi-query](https://socialify.git.ci/VincentZyuApps/koishi-plugin-wydashen-guangyi-query/image?description=1&font=Bitter&forks=1&issues=1&language=1&logo=https%3A%2F%2Fupload.wikimedia.org%2Fwikipedia%2Fcommons%2Ff%2Ff3%2FKoishi.js_Logo.png&name=1&owner=1&pulls=1&stargazers=1&theme=Auto)

# koishi-plugin-wydashen-guangyi-query 🕊️

[![npm](https://img.shields.io/npm/v/koishi-plugin-wydashen-guangyi-query?style=flat-square)](https://www.npmjs.com/package/koishi-plugin-wydashen-guangyi-query)
[![npm downloads](https://img.shields.io/npm/dm/koishi-plugin-wydashen-guangyi-query?style=flat-square)](https://npm-stat.com/charts.html?package=koishi-plugin-wydashen-guangyi-query)

[![GitHub - Plugin](https://img.shields.io/badge/GitHub-插件主仓-181717?logo=github&style=for-the-badge)](https://github.com/VincentZyuApps/koishi-plugin-wydashen-guangyi-query)
[![Gitee - Plugin](https://img.shields.io/badge/Gitee-插件主仓-C71D23?logo=gitee&style=for-the-badge)](https://gitee.com/vincent-zyu/koishi-plugin-wydashen-guangyi-query)
<br>
[![GitHub - Docs](https://img.shields.io/badge/GitHub-文档页面-181717?logo=github&style=for-the-badge)](https://github.com/VincentZyuApps/wydashen-guangyi-query-vitepress-doc-page)
[![Gitee - Docs](https://img.shields.io/badge/Gitee-文档页面-C71D23?logo=gitee&style=for-the-badge)](https://gitee.com/vincent-zyu/wydashen-guangyi-query-vitepress-doc-page)

[![Koishi Forum](https://img.shields.io/badge/Koishi%20Forum-12378-5546A3?style=for-the-badge&logo=data%3Aimage%2Fpng%3Bbase64%2CiVBORw0KGgoAAAANSUhEUgAAABIAAAASCAYAAABWzo5XAAABU0lEQVR42p2UQSsFYRSGnxnqLuytKWKpKFkQNsS%2FsOHPWPADLCmxU5S7UzYWNrJR7lYiRF2FeWzOMKZ7mXHqNNP5vvP2nu%2B850CY2lP4X1K31ZbaDm%2BpO%2Bpyp5wfAXVEPfRvO1JHf4AVQGbUh7j4EZ4VkrNCXPVRnf3CUBN1SH2KC28VGOV3ntRhNclZHdcAKYM11QR1oVBOXctzFlNgBTC8qmXxPQEegbVeYApIgJT6tg%2F0AdMp0B%2FBpCabK2AAmAAa%2F2GRBft1oBFPkqTAba7LCiAfQC9wClwAY1HJHepuiO29Yrsf1Dn1uiDU3RTYCtTkl1Leg8k9MB4NGgReI28rV3azgyCz0og01Xl1Uz1QX8uCTELm3UbkTF1VJ9Wr0tn3iBSGdjYG0XivE3VN3VD31PM4a3cc2tIGGI0VkTO7rLxGuiy25ejmjfqsvkSXui62TxaK03td4FXTAAAAAElFTkSuQmCC&logoColor=white)](https://forum.koishi.xyz/t/topic/12378)
[![awa群-zyu建的qq群](https://img.shields.io/badge/awa群_zyu建的qq群-1085190201-12B7F5?style=flat-square&logo=qq&logoColor=white)](https://qm.qq.com/q/4vjto4V7Di)
[![光遇Bot群](https://img.shields.io/badge/光遇Bot群-475328908-D63A4D?style=flat-square&logo=qq&logoColor=white)](https://qm.qq.com/q/oVxZoksppK)

> 🌐 **在线交互式文档站 (GitHub Pages)**: [https://vincentzyuapps.github.io/wydashen-guangyi-query-vitepress-doc-page/](https://vincentzyuapps.github.io/wydashen-guangyi-query-vitepress-doc-page/)

查询**光遇国服**玩家的**光翼（Winged Light）**获取情况，支持 **Puppeteer** 和 **@napi-rs/canvas** 双渲染引擎。

输入玩家角色ID，即可生成一张光翼收集情况的图片，按地图分类展示已收集与未收集的光翼。

<p><del>💬 插件使用问题 / 🐛 Bug反馈 / 👨‍💻 插件开发交流，欢迎加入QQ群：<b>259248174</b> 🎉（这个群G了</del></p>
<p>💬 插件使用问题 / 🐛 Bug反馈 / 👨‍💻 插件开发交流，欢迎加入QQ群：<b>1085190201</b> 🎉</p>
<p>🤖 Nonebot / Koishi /  Zerobot... Python JavaScript TypeScript Go... 等等技术交流 欢迎也来讨论 sky光遇bot交流qq群：<b>475328908</b></p>
<p>💡 在群里直接艾特我，回复的更快哦~ ✨</p>

> ⚠️ 如果查询光翼的后端挂了，请到群里找 **@VincentZyu** 反馈~

---

## ⚡ 双引擎渲染

本插件支持两种渲染方式：

- **Puppeteer 渲染** — 默认方式，需要 puppeteer 服务，效果精美
- **@napi-rs/canvas 渲染** — 可选方式，无需 Puppeteer，性能更高，支持深色模式

---

## 🎮 指令

| 指令 | 说明 |
| --- | --- |
| `查询光翼-pptr <角色ID>` | 使用 Puppeteer 出图，也可用 `查询光翼-puppeteer` 或 `awa-query-guangyi-puppeteer` |
| `查询光翼-canvas <角色ID>` | 使用 @napi-rs/canvas (Skia) 渲染（性能更高 ⚡） |
| `查询光翼-forward <角色ID>` | 以合并转发消息返回（仅 OneBot 平台） |
| `查询光翼-text <角色ID>` | 文字结果默认最多 2333 字，超长时用「……」省略中间明细，保留末尾署名 |
| `获取id方法` | 查看如何获取自己的角色ID |
| `刷新光翼` | 手动刷新光翼映射数据 |

在「文字输出设置」中可将 `textMaxLength` 调为 100 到 99999 之间的整数，步长为 1。提示和署名计入长度。聊天平台可能另有发送限制。

### 查询光翼 \<玩家id\>
> ↓ 返回结果如下（示例）：仅展示顶部 20% 高度，想要看全图效果可点击[这里](https://github.com/VincentZyuApps/koishi-plugin-wydashen-guangyi-query/blob/main/doc/images/preview/gen_image_pptr.png)跳转 GitHub 查看

![doc/images/preview/gen_image_pptr.short.png](https://cdn.jsdelivr.net/gh/VincentZyuApps/koishi-plugin-wydashen-guangyi-query@main/doc/images/preview/gen_image_pptr.short.png)

### 查询光翼-canvas \<玩家id\>
> ↓ 返回结果如下（示例）：仅展示顶部 20% 高度，想要看全图效果可点击[这里](https://github.com/VincentZyuApps/koishi-plugin-wydashen-guangyi-query/blob/main/doc/images/preview/gen_image_canvas.png)跳转 GitHub 查看

![doc/images/preview/gen_image_canvas.short.png](https://cdn.jsdelivr.net/gh/VincentZyuApps/koishi-plugin-wydashen-guangyi-query@main/doc/images/preview/gen_image_canvas.short.png)

### 查询光翼-forward \<玩家id\>
> 返回结果如下（示例）
![doc/images/preview/gen_image_forward.png](https://cdn.jsdelivr.net/gh/VincentZyuApps/koishi-plugin-wydashen-guangyi-query@main/doc/images/preview/gen_image_forward.png)

### 获取id方法
> 返回结果如下
![assets/tutorial/tutorial_20260614_html.png](https://cdn.jsdelivr.net/gh/VincentZyuApps/koishi-plugin-wydashen-guangyi-query@main/assets/tutorial/tutorial_20260614_html.png)

### QQ 官方 Bot Markdown 按钮消息
> 返回结果如下（示例）
![doc/images/preview/qq_markdown_button.png](https://cdn.jsdelivr.net/gh/VincentZyuApps/koishi-plugin-wydashen-guangyi-query@main/doc/images/preview/qq_markdown_button.png)

---

## 📚 更多文档

| 文档 | 说明 |
|------|------|
| [📡 API 文档](doc/api.md) | 后端 API 端点说明 |
