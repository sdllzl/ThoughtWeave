# ThoughtWeave

> 把纷繁的思绪，织成清晰的地图。

ThoughtWeave 是一款面向 Windows 的**离线思维导图工作室**：小巧、迅捷、界面克制而精致，像一张被认真设计过的纸。所有导图只保存在你自己的电脑上，自动保存、原子写入、版本快照与崩溃恢复共同守住每一条想法。

**下载**：[GitHub Releases · 最新版本](https://github.com/sdllzl/ThoughtWeave/releases/latest) — Windows 10/11 x64 · 安装包与免安装版

![ThoughtWeave 首页](docs/screenshots/home.png)

| 编辑界面 | 暗色主题 · 组织架构 |
| --- | --- |
| ![编辑器](docs/screenshots/editor.png) | ![暗色主题](docs/screenshots/editor-dark.png) |

| 置顶精简小窗 | 快捷键与操作指南 |
| --- | --- |
| ![置顶小窗](docs/screenshots/mini.png) | ![快捷键](docs/screenshots/shortcuts.png) |

![首页外观主题](docs/screenshots/appearances.png)

---

## 为什么是 ThoughtWeave

- **真正离线**：没有账号、云端、遥测或网络请求；页面使用严格 CSP，`connect-src 'none'`。
- **数据安全优先**：每次编辑在约 0.2 秒内自动落盘；写入采用「临时文件 → fsync → 备份旧版 → 原子替换」，任何一步出错都不会破坏原文件。
- **小窗置顶模式**：一键切换为 520×430 左右的置顶小窗，拖拽、键盘编辑、标记、搜索大多仍可用，适合一边看资料一边梳理思路。
- **主流格式互通**：导入 / 导出 XMind、FreeMind、OPML、Markdown，导出 PNG / SVG；原生 `.tww` 为可读 JSON。
- **布局与配色丰富但不堆砌**：10 种结构布局、18 套手调配色（11 亮色 + 7 暗色，含克莱因蓝、多巴胺、液态铬、酸性机能等现代风格）、16 个可直接使用的中文模板。
- **自由布局**：任意主题都可拖动，子树自动跟随；`Shift + 拖动` 改变父子关系；一键恢复自动排布。
- **键盘顺手**：`Tab` 子主题、`Enter` 同级、`F2` 编辑、方向键选主题、`Ctrl+Z/Y`、`Ctrl+S`、`Ctrl+F`、`Ctrl+0` 等与主流导图软件习惯一致。

---

## 功能一览

### 画布与主题
- 10 种自动布局：经典导图、向右 / 向左逻辑、组织架构、向上组织、树形图、时间轴、鱼骨图、括号图、环状放射。
- 18 套主题：宣纸墨韵、青花瓷、青瓷、北欧峡湾、沙丘暖阳、紫藤晨雾、素白、克莱因蓝、多巴胺、液态铬、黄油拿铁、午夜极光、曜石鎏金、深海静谧、霓虹夜行、绯红剧院、酸性机能、石墨电光。编辑器外壳、面板与画布底色随主题整体切换。
- 右侧「外观与画布」面板可通过面板右上角的关闭按钮或顶栏按钮随时收起，给画布让出完整空间；面板开关偏好会被记住。
- 每个主题可单独调整：6 种形状（自动 / 圆角 / 胶囊 / 矩形 / 下划线 / 无框）、填充色、文字色、加粗、斜体、字号；可一键重置。
- 连接线样式：默认 / 曲线 / 直线 / 折线；间距：紧凑 / 标准 / 舒展。
- 节点级能力：多行文字（编辑时 `Shift+Enter`）、备注、超链接、16 种标记（优先级 1–5、进度 25/50/75/100%、星标、重点、疑问、灵感、已完成、风险、心动）、折叠 / 展开子主题。
- **关联线**：从任意主题拉一条带箭头的关系线到另一主题，可编辑标签、颜色、弯曲方向；标签显示在线条上（空标签不占画面）。
- **拖动定位**：直接拖动移动主题及其子树；`Shift + 拖动` 把主题移动到另一个主题下（阻止拖到自己的后代里）；位置会保存并在下次打开时还原。
- 搜索：`Ctrl+F` 查找主题，匹配文字高亮，`Enter / Shift+Enter` 在结果间跳转。

### 模板库（16 个）
空白画布、项目启动会、本周工作计划、产品路线图、团队组织架构、知识体系拆解、创意风暴、问题归因分析、SWOT 战略分析、读书笔记、会议纪要、方案对比决策、年度目标蓝图、季度 OKR 对齐、需求拆解工作坊、旅行计划。

每个模板都是一份完整可用的导图；首页缩略图由真实布局引擎实时渲染，所见即所得。

### 界面外观（首页）
- 6 套界面外观：**宣纸暖白**（默认）、**霜瓷冷白**、**青瓷薄雾**、**雾紫暮色**（亮色）；**墨夜**、**松墨夜**（暗色）。
- 入口在首页左下角「外观」：打开面板即可实时预览与切换，选择会写入设置并记住；启动窗口底色也会匹配所选外观，避免深色外观启动时闪白。
- 首页上打开的弹窗（快捷键指南、恢复提示等）会跟随当前界面外观；进入编辑器后，窗口边框、面板与弹窗仍由当前导图的配色主题决定。
- 界面外观与导图主题互不影响：切换外观不会改动任何导图的内容或主题，导图主题也不会改变首页外观。

### 窗口
- 自绘无边框标题栏，含最小化 / 最大化 / 关闭与拖拽区域。
- 标题栏或面板中的图钉按钮可切换**窗口置顶**（偏好会保存）。
- **精简小窗**：进入后窗口缩到屏幕右上方并始终置顶，隐藏所有面板；顶部保留拖动条、置顶标识、还原与关闭按钮。退出后恢复原来的窗口位置、大小与最大化状态。
- 窗口尺寸、最大化状态与面板开关会被记住。

### 文件与导入导出

| 格式 | 导出 | 导入 | 说明 |
| --- | --- | --- | --- |
| ThoughtWeave `.tww` | ✅ | ✅ | 原生 JSON，完整保留布局、样式、备注、标记、关联线、折叠与手动位置 |
| XMind `.xmind` | ✅ | ✅ | 导出为现代 XMind（`content.json` + `metadata.json` + `manifest.json`，含结构、备注、标记、样式与关联线）；导入同时支持现代 `content.json` 与 XMind 8 旧版 `content.xml` |
| FreeMind `.mm` | ✅ | ✅ | 文本、层级、备注、折叠、颜色；可被 FreeMind / Freeplane 及 XMind 等读取 |
| OPML `.opml` | ✅ | ✅ | 标准大纲，含 `_note` 备注 |
| Markdown `.md` | ✅ | ✅ | 标题 + 列表大纲；导入支持标题、无序 / 有序列表、嵌套缩进、行内标记、引用备注、代码块忽略与纯文本回退 |
| PNG | ✅ | — | 2× 高清整图，超大时自动限制在 8192px 内 |
| SVG | ✅ | — | 独立矢量文件，含背景、连接线、标记、关联线与标签 |
| JSON | — | ✅ | 等同 `.tww`（导入为副本） |

> XMind 说明：导出遵循现代 XMind 的 JSON 工作簿结构，导入多工作表文件时会选择内容最多的工作表。ThoughtWeave 特有的括号图 / 环状放射在 XMind 中会映射到最接近的原生结构（向右逻辑 / 顺时针导图）；重新导入时可能表现为对应结构而非原布局。本项目未内置 XMind 软件本身，无法替代在目标软件中的人工打开确认；如果你在某个版本遇到兼容问题，欢迎反馈样例文件。

也可以把文件**拖进窗口**直接导入；`.txt` 会按 Markdown / 大纲解析。

---

## 快捷键与操作

| 操作 | 按键 / 手势 |
| --- | --- |
| 添加子主题 | `Tab` |
| 添加同级主题（选中中心主题时添加子主题） | `Enter` |
| 编辑所选主题 | `F2` 或双击 |
| 编辑时换行 / 提交 / 取消 | `Shift+Enter` / `Enter` / `Esc` |
| 在编辑中提交并添加子主题 | `Tab` |
| 删除所选主题或关联线 | `Delete` / `Backspace` |
| 在同级中前移 / 后移 | `Alt+↑` / `Alt+↓` |
| 按方向选择主题 | 方向键 |
| 撤销 / 重做 | `Ctrl+Z` / `Ctrl+Y` 或 `Ctrl+Shift+Z` |
| 复制 / 剪切 / 粘贴 | `Ctrl+C` / `Ctrl+X` / `Ctrl+V`（可跨导图粘贴子树；也可粘贴剪贴板纯文本，每行一个子主题） |
| 保存 / 另存为 | `Ctrl+S` / `Ctrl+Shift+S`。草稿按 `Ctrl+S` 会打开另存为对话框 |
| 新建 / 打开 | `Ctrl+N` / `Ctrl+O` |
| 查找主题 | `Ctrl+F`，`Enter` 下一个，`Shift+Enter` 上一个 |
| 导出与分享 | `Ctrl+E` |
| 打开所选主题的链接（无链接时定位到链接输入框） | `Ctrl+K` |
| 适应画布 / 实际大小 | `Ctrl+0` / `Ctrl+1` |
| 放大 / 缩小 | `Ctrl+=` / `Ctrl+-`，或 `Ctrl+滚轮` / 触控板捏合 |
| 平移画布 | 拖动空白、鼠标中键拖动、`空格 + 拖动`、滚轮 / 触控板双指 |
| 自由移动主题 | 直接拖动主题（单元偏移，可同时移动任意多个主题） |
| 改变父主题 | `Shift + 拖动` 主题到目标主题上 |
| 上下文菜单 | 右键主题或空白 |
| 重置所有拖动位置 | 双击空白 / 画布面板「重置所有拖动位置」/ 空白右键 |
| 打开快捷键面板 | `?` 或 `Ctrl+/` |

> 提示：自由拖动采用「相对自动布局的偏移」模型。自动布局始终保持完整的整齐排布；拖动只影响显示位置。重新切换布局或增删主题时，自动排布仍会为所有主题保留位置，因此点一下「重置所有拖动位置」即可回到完全整齐的状态。

---

## 数据安全设计

ThoughtWeave 把「程序问题不应导致数据丢失」当作硬约束，主要机制如下：

1. **短防抖自动保存**：内容变化后约 0.22 秒自动写入。输入标题、备注等连续文本会合并撤销快照，但每次输入都会触发自动保存计划。
2. **原子写入**：先写入同目录临时文件并 `fsync`，再进行替换；Windows 上遇到文件占用会先保留旧版 `.bak` 再重试。磁盘写满、权限不足、目录只读等错误不会破坏已有文件。
3. **双份兜底**：真实文件旁会保留上一版的 `<文件名>.tww.bak`。打开时若主文件损坏或缺失，会自动回退到 `.bak` 并给出提示。
4. **崩溃恢复日志**：每次写入前，先在 `%APPDATA%\ThoughtWeave\recovery\` 记录带完整文档的 dirty journal；写入成功后标记 clean。若程序在写入中途被强杀或断电，下次启动会检测到版本号领先的日志，并弹出「发现未保存的修改」恢复面板，可逐条恢复或忽略。忽略只删除日志，不会碰已保存的文件。
5. **版本历史**：每个文档最多保留最近 15 个本机版本快照（`backups/<docId>/`）。手动 `Ctrl+S` 强制建档；日常编辑约每 5 分钟自动留档；恢复旧版本前会先为当前内容自动留档，因此恢复操作本身也可回退。
6. **取消 / 关闭前的强制保存**：关闭窗口时，渲染进程会先提交正在编辑但尚未回车的文字并等待写入完成，然后窗口才真正关闭（主进程另有 2.6 秒兜底，避免死锁）。再次强调：崩溃日志会覆盖兜底场景。
7. **草稿机制**：新建 / 导入 / 模板产生的文档先保存在 `drafts/`，不会污染你的文档目录；第一次按 `Ctrl+S` 才选择真正的 `.tww` 位置，保存成功后删除草稿。即使一次都没保存，草稿也会出现在「最近编辑」里。
8. **撤销 / 重做**：最多 120 步，整份文档快照；拖动、样式、标记、关联线、删除操作均可撤销。历史版本恢复也会进入撤销栈。
9. **本地与隔离**：渲染进程开启 `contextIsolation`、关闭 `nodeIntegration`、启用 `sandbox`，仅通过 `preload` 暴露白名单 IPC；禁止页面跳转与新窗口；外部链接仅允许 `http/https` 且必须由用户主动触发；不加载任何远程脚本、字体或图片。
10. **单实例与文件关联**：`.tww` 默认关联到 ThoughtWeave（由安装包注册）；重复启动会聚焦已有窗口并打开传入文件。

### 数据存放位置

| 内容 | 位置 |
| --- | --- |
| 设置、最近列表 | `%APPDATA%\ThoughtWeave\settings.json`、`recent.json` |
| 未另存的草稿 | `%APPDATA%\ThoughtWeave\drafts\` |
| 崩溃恢复日志 | `%APPDATA%\ThoughtWeave\recovery\` |
| 历史版本 | `%APPDATA%\ThoughtWeave\backups\<文档 ID>\` |
| 错误日志（仅在出错时） | `%APPDATA%\ThoughtWeave\logs\main.log` |
| 默认导出目录 | `文档\ThoughtWeave\` |

首页左下角与编辑器「画布」面板均有「打开数据目录」入口。

---

## 安装与使用

### 下载安装

前往 [GitHub Releases](https://github.com/sdllzl/ThoughtWeave/releases/latest) 下载最新版本（当前为 `v1.2.0`）：

| 文件 | 大小 | 说明 |
| --- | --- | --- |
| [`ThoughtWeave-Setup-1.2.0.exe`](https://github.com/sdllzl/ThoughtWeave/releases/download/v1.2.0/ThoughtWeave-Setup-1.2.0.exe) | 约 104 MB | NSIS 安装包。可选择安装位置，创建开始菜单 / 桌面快捷方式，注册 `.tww` 文件关联；支持在「设置 → 应用」中正常卸载。 |
| [`ThoughtWeave-1.2.0-win-x64.zip`](https://github.com/sdllzl/ThoughtWeave/releases/download/v1.2.0/ThoughtWeave-1.2.0-win-x64.zip) | 约 142 MB | 免安装压缩包，解压后运行 `ThoughtWeave.exe`。 |

校验值见 Release 附件 [`SHA256SUMS-1.2.0.txt`](https://github.com/sdllzl/ThoughtWeave/releases/download/v1.2.0/SHA256SUMS-1.2.0.txt)：

```text
2ddd099f78d62edbad454013fadd061e4463351fc4abdb2e5e0c7814d91c13d3  ThoughtWeave-Setup-1.2.0.exe
ba33ffe2b01189207c6f11ec435b3688a94558469673b665561ac21ad5924d8a  ThoughtWeave-1.2.0-win-x64.zip
```

> 当前构建**未做商业代码签名**。部分 Windows 电脑首次运行可能弹出 SmartScreen「未知发布者」提示，选择「更多信息 → 仍要运行」即可。安装包不会修改系统级目录，默认按当前用户安装。

### 本地构建产物

执行 `npm run dist` 后，`release/` 目录（不纳入版本控制）中会生成：

- `ThoughtWeave-Setup-1.2.0.exe`：NSIS 安装包（约 104 MB）。
- `win-unpacked/`：未打包目录，可直接运行其中的 `ThoughtWeave.exe`，也可压缩为免安装包。

### 从源码运行

环境要求：Windows 10/11 x64、Node.js 20+（开发使用 22）、npm。

```bash
npm install            # 如 Electron 下载缓慢：ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/ npm install
npm run build          # 生成渲染包 + 应用图标（dist/、build/、assets/）
npm start              # 构建并启动 Electron 应用
```

### 测试

```bash
npm test               # 单元测试：模板、XMind/FreeMind/OPML/Markdown 往返、文档规范化
npm run test:e2e       # Playwright 驱动真实 Electron 的端到端测试与崩溃恢复 / .bak 回退 / 关闭落盘
```

端到端测试覆盖：模板与分类、标题与节点编辑、撤销重做、拖动与 `Shift` 换父、形状/填充/斜体/标记/折叠、关联线与标签、搜索、布局与主题面板、版本历史与恢复、六种导出、置顶与精简小窗的双向切换、最近编辑与 OPML 导入、退出清理、崩溃日志恢复、损坏主文件回退 `.bak`、编辑中关闭窗口的落盘握手。截图保存在 `tests/e2e/artifacts/`。

### 打包

```bash
npm run dist           # 生成 release/ThoughtWeave-Setup-1.2.0.exe 与 release/win-unpacked
npm run pack           # 仅生成未打包目录，便于快速验证
```

如在国内网络下需要镜像：

```bash
ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/ \
ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/ \
npm run dist
```

---

## 技术架构

- **运行时**：Electron（Windows x64，Chromium 沙箱），无运行时 npm 依赖 —— 主进程只用 Node 内置模块，渲染层由 esbuild 打成单文件。
- **包体**：`app.asar` 约 0.9 MB；主要体积来自 Electron 运行时。压缩后的安装包约 104 MB。
- **渲染层**：原生 JavaScript + 手写 SVG / HTML 混合渲染（节点与连线排版引擎、撤销栈、状态机、SVG 导出器、格式转换器），无前端框架。
- **字体**：界面数字与拉丁文使用内置的 Manrope / Newsreader 可变字体（SIL OFL）；中文使用系统字体回退（Microsoft YaHei UI / SimSun / PingFang SC 等），完全离线。
- **图标**：Lucide（ISC）按需打包含用到的子集。

```text
src/
  main/
    main.js       主进程：窗口、置顶 / 小窗、保存队列、备份、恢复、IPC、单实例
    safety.js     原子写入、.bak 回退、读取校验、错误文案
  preload/
    preload.js    contextBridge 白名单 API；早期事件缓冲，避免启动期丢文件打开事件
  renderer/
    index.html    严格 CSP 的空壳页面
    styles/       设计系统与全部样式（含字体）
    src/
      app.js      渲染进程控制器：状态、历史、保存、交互、快捷键、导出、恢复
      views.js    首页 / 编辑器 / 面板 / 弹层 / 弹窗的 HTML 构建
      layouts.js  10 种布局算法、视觉解析、文字测量、关联线几何
      doc.js      文档模型、规范化、遍历、子树复制
      formats.js  XMind / FreeMind / OPML / Markdown 导入导出
      svg.js      独立 SVG 渲染与 PNG 栅格化
      themes.js   18 套主题
      templates.js 16 个模板
      catalog.js  布局与样式目录
      markers.js  16 种标记的 DOM / SVG 渲染
      icons.js    按需图标 SVG 输出
      ui.js       品牌图形、布局图示、首页插画
      util.js     颜色、时间、编码等工具
tests/
  unit/           格式与模型单元测试
  e2e.mjs         端到端验收
scripts/          构建与图标生成脚本
```

---

## 已知边界与取舍

- 一个窗口同时编辑一张导图；导入多工作表 XMind 时只取内容最多的工作表。
- 不包含云同步、协作、图片 / 附件、概要（Summary）、外框（Boundary）、演示模式、PDF 导出与打印。这些是有意为之：保持应用轻、快、离线、可审计。
- 节点支持自动换行与手动换行、备注、链接、标记与关联线，但未实现富文本（局部着色、局部字号）。
- 手动拖动的位置以偏移保存，不参与自动避让；需要整齐排布时请点「重置所有拖动位置」。
- 历史版本每个文档最多 15 份；如需长期归档，请使用导出或「另存为」。
- FreeMind `.mm` 与 OPML 为纯层级 / 文本交换格式，不保留 ThoughtWeave 的形状、主题和手动位置；备注与层级会保留。
- 安装包未签名，未接入自动更新；应用不会自行联网检查版本。

---

## 许可与致谢

ThoughtWeave 源码以 MIT 许可发布（见 [LICENSE](LICENSE)）。

感谢 Electron、Lucide、fflate、Manrope、Newsreader 等开源项目。  
图标由项目内 `scripts/make-icons.mjs` 生成。

愿你的每一个念头，都被好好地织进一张清晰的地图。
