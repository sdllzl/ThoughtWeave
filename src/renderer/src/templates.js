// Curated starting points. Each template builds a complete native document.
import { uid } from './util.js';

const n = (text, children = [], extra = {}) => ({ id: uid('n'), text, children, ...extra });

function makeDoc({ title, theme, layout, root, density = 1, titleAuto = false }) {
  const now = Date.now();
  return {
    format: 'thoughtweave',
    version: 1,
    id: uid('d'),
    title,
    titleAuto,
    createdAt: now,
    updatedAt: now,
    rev: 0,
    theme,
    layout,
    line: 'auto',
    density,
    root,
    relationships: [],
  };
}

export const TEMPLATE_CATEGORIES = ['全部', '经典', '逻辑', '组织', '规划', '创意'];

export const TEMPLATES = [
  {
    id: 'blank',
    name: '空白画布',
    en: 'Blank Canvas',
    category: '经典',
    description: '一张干净的宣纸，留给第一个念头。',
    layout: 'mindmap',
    theme: 'ink',
    build: () =>
      makeDoc({
        title: '未命名导图',
        titleAuto: true,
        theme: 'ink',
        layout: 'mindmap',
        root: n('中心主题'),
      }),
  },
  {
    id: 'project',
    name: '项目启动会',
    en: 'Project Kickoff',
    category: '经典',
    description: '目标、里程碑、分工与风险，一页对齐。',
    layout: 'mindmap',
    theme: 'fjord',
    build: () =>
      makeDoc({
        title: '项目启动会',
        theme: 'fjord',
        layout: 'mindmap',
        root: n('项目启动', [
          n('目标与范围', [n('核心目标'), n('成功标准'), n('暂不包含')]),
          n('关键里程碑', [n('需求调研 · W1'), n('方案评审 · W2'), n('灰度上线 · W4')], { markers: ['flag'] }),
          n('团队分工', [n('产品 · 林溪'), n('设计 · 周野'), n('研发 · 陈舟')]),
          n('风险与预案', [n('排期紧张', [], { markers: ['warning'] }), n('资源缺口'), n('外部依赖')]),
          n('沟通机制', [n('每日站会'), n('周五复盘')], { markers: ['check'] }),
        ]),
      }),
  },
  {
    id: 'weekly',
    name: '本周工作计划',
    en: 'Weekly Plan',
    category: '逻辑',
    description: '用清晰的优先级，安排真正重要的事。',
    layout: 'logic-right',
    theme: 'celadon',
    build: () =>
      makeDoc({
        title: '本周工作计划',
        theme: 'celadon',
        layout: 'logic-right',
        root: n('本周计划', [
          n('重点工作', [n('完成产品方案评审', [], { markers: ['priority-1', 'progress-50'] }), n('梳理下季度路线图', [], { markers: ['priority-2'] }), n('用户访谈 5 位', [], { markers: ['progress-25'] })]),
          n('日常推进', [n('需求池整理'), n('数据周报', [], { markers: ['check'] }), n('跨组同步')]),
          n('会议与沟通', [n('周一 · 项目对齐'), n('周三 · 设计评审'), n('周五 · 团队复盘')]),
          n('学习成长', [n('阅读 2 篇长文'), n('整理方法论卡片')]),
          n('周末留白', [n('一次长距离散步'), n('不看工作消息')], { markers: ['heart'] }),
        ]),
      }),
  },
  {
    id: 'roadmap',
    name: '产品路线图',
    en: 'Product Roadmap',
    category: '规划',
    description: '沿时间轴铺开四季度的产品节奏。',
    layout: 'timeline',
    theme: 'dune',
    build: () =>
      makeDoc({
        title: '2027 产品路线图',
        theme: 'dune',
        layout: 'timeline',
        root: n('2027 路线图', [
          n('Q1 · 体验焕新', [n('全新导航'), n('性能提速 40%')], { markers: ['check'] }),
          n('Q2 · 智能协作', [n('AI 摘要'), n('实时共编')], { markers: ['progress-50'] }),
          n('Q3 · 开放生态', [n('插件市场'), n('开放 API')]),
          n('Q4 · 全球化', [n('多语言'), n('海外支付')]),
        ]),
      }),
  },
  {
    id: 'org',
    name: '团队组织架构',
    en: 'Org Structure',
    category: '组织',
    description: '自上而下呈现团队、职责与汇报关系。',
    layout: 'org-down',
    theme: 'abyss',
    build: () =>
      makeDoc({
        title: '团队组织架构',
        theme: 'abyss',
        layout: 'org-down',
        root: n('产品研发中心', [
          n('产品设计部', [n('产品策略组'), n('体验设计组')]),
          n('前端体验组', [n('Web 平台'), n('桌面客户端')]),
          n('后端平台组', [n('协作引擎'), n('数据服务')]),
          n('质量与运维', [n('测试效能'), n('稳定性保障')]),
          n('数据智能组', [n('数据分析'), n('算法应用')]),
        ]),
      }),
  },
  {
    id: 'knowledge',
    name: '知识体系拆解',
    en: 'Knowledge Tree',
    category: '经典',
    description: '把一个领域拆成可学习、可复习的树。',
    layout: 'tree',
    theme: 'porcelain',
    build: () =>
      makeDoc({
        title: '知识体系拆解',
        theme: 'porcelain',
        layout: 'tree',
        root: n('学习主题', [
          n('核心概念', [n('定义与边界'), n('关键术语'), n('一句话总结')]),
          n('原理机制', [n('它是如何运作的'), n('为什么有效')]),
          n('实践方法', [n('入门练习'), n('进阶技巧'), n('常见工具')]),
          n('常见误区', [n('望文生义'), n('忽略前提条件')], { markers: ['warning'] }),
          n('延伸阅读', [n('经典书目'), n('优质课程')], { note: '把最有启发的 3 条观点记录在这里，定期回顾。' }),
        ]),
      }),
  },
  {
    id: 'brainstorm',
    name: '创意风暴',
    en: 'Radial Brainstorm',
    category: '创意',
    description: '从中心向四周放射，让联想自由生长。',
    layout: 'radial',
    theme: 'neon',
    build: () =>
      makeDoc({
        title: '创意风暴',
        theme: 'neon',
        layout: 'radial',
        root: n('创意风暴', [
          n('产品体验', [n('极简上手'), n('情绪化反馈')]),
          n('内容表达', [n('品牌语气'), n('视觉符号')]),
          n('增长实验', [n('邀请机制'), n('社区共创')]),
          n('服务触点', [n('售后关怀'), n('会员礼遇')]),
          n('技术想象', [n('智能摘要'), n('离线可用')]),
        ]),
      }),
  },
  {
    id: 'fishbone',
    name: '问题归因分析',
    en: 'Fishbone Analysis',
    category: '逻辑',
    description: '从人、流程、技术与环境寻找根因。',
    layout: 'fishbone',
    theme: 'obsidian',
    build: () =>
      makeDoc({
        title: '问题归因分析',
        theme: 'obsidian',
        layout: 'fishbone',
        root: n('转化率下降', [
          n('产品体验', [n('路径冗长'), n('卖点不清')]),
          n('流量质量', [n('素材疲劳'), n('定向偏移')]),
          n('运营活动', [n('节奏断档'), n('权益不足')]),
          n('技术性能', [n('首屏较慢'), n('支付失败')], { markers: ['warning'] }),
          n('外部因素', [n('竞品促销'), n('季节波动')]),
        ]),
      }),
  },
  {
    id: 'swot',
    name: 'SWOT 战略分析',
    en: 'SWOT Analysis',
    category: '逻辑',
    description: '用括号图梳理优势、劣势、机会与威胁。',
    layout: 'brace',
    theme: 'mono',
    build: () =>
      makeDoc({
        title: 'SWOT 战略分析',
        theme: 'mono',
        layout: 'brace',
        root: n('战略分析', [
          n('优势 S', [n('产品体验领先'), n('品牌口碑良好'), n('现金流健康')]),
          n('劣势 W', [n('获客成本偏高'), n('团队能力缺口')]),
          n('机会 O', [n('细分需求增长'), n('新技术红利')]),
          n('威胁 T', [n('价格战加剧'), n('替代方案涌现')], { markers: ['warning'] }),
        ]),
      }),
  },
  {
    id: 'book',
    name: '读书笔记',
    en: 'Reading Notes',
    category: '经典',
    description: '把一本书读薄：论点、概念与行动。',
    layout: 'mindmap',
    theme: 'wine',
    build: () =>
      makeDoc({
        title: '《思考，快与慢》读书笔记',
        theme: 'wine',
        layout: 'mindmap',
        root: n('《思考，快与慢》', [
          n('核心论点', [n('系统 1 · 快速直觉'), n('系统 2 · 缓慢理性')]),
          n('关键概念', [n('锚定效应'), n('损失厌恶'), n('框架效应'), n('可得性启发')]),
          n('精彩摘录', [n('“我们对自己认知的局限一无所知。”')], { markers: ['star'] }),
          n('我的行动', [n('重要决策留出冷却期'), n('主动寻找反面证据'), n('记录三个近期判断偏差')]),
          n('延伸书单', [n('《噪声》'), n('《助推》')]),
        ]),
      }),
  },
  {
    id: 'meeting',
    name: '会议纪要',
    en: 'Meeting Notes',
    category: '逻辑',
    description: '结论、行动项与负责人，一目了然。',
    layout: 'logic-right',
    theme: 'porcelain',
    build: () =>
      makeDoc({
        title: '产品评审会 · 会议纪要',
        theme: 'porcelain',
        layout: 'logic-right',
        root: n('产品评审会', [
          n('会议信息', [n('时间 · 周四 14:00'), n('地点 · 3F 研讨室'), n('参会 · 产品 / 设计 / 研发')], { note: '会前请提前阅读需求文档 v1.2。' }),
          n('议题回顾', [n('新版首页方案'), n('新手引导流程')]),
          n('关键结论', [n('采用方案 B 的信息架构', [], { markers: ['check'] }), n('首版收敛为 3 个核心模块'), n('补充空状态与异常流程')]),
          n('行动项', [n('交互稿定稿 · 周野 · 周二', [], { markers: ['priority-1'] }), n('技术预研 · 陈舟 · 周四', [], { markers: ['progress-25'] })]),
          n('待确认事项', [n('数据埋点口径'), n('灰度发布范围')], { markers: ['question'] }),
        ]),
      }),
  },
  {
    id: 'decision',
    name: '方案对比决策',
    en: 'Decision Matrix',
    category: '逻辑',
    description: '把选项、维度与取舍放在同一张图上。',
    layout: 'logic-right',
    theme: 'lilac',
    build: () =>
      makeDoc({
        title: '方案对比决策',
        theme: 'lilac',
        layout: 'logic-right',
        root: n('选型决策', [
          n('方案 A · 自研', [n('优势 · 深度贴合'), n('成本 · 6 人月'), n('风险 · 周期较长')]),
          n('方案 B · 开源改造', [n('优势 · 起步更快'), n('成本 · 3 人月'), n('风险 · 社区维护成本')], { markers: ['flag'] }),
          n('方案 C · 采购', [n('优势 · 即开即用'), n('成本 · 持续订阅费'), n('风险 · 数据与定制受限')]),
          n('评估维度', [n('体验一致性 · 30%'), n('交付周期 · 25%'), n('长期成本 · 25%'), n('演进空间 · 20%')]),
          n('倾向建议', [n('先以 B 验证，再逐步自研核心模块')], { markers: ['star'] }),
        ]),
      }),
  },
  {
    id: 'annual',
    name: '年度目标蓝图',
    en: 'Yearly Compass',
    category: '规划',
    description: '事业、健康、关系与财富，一起看见。',
    layout: 'mindmap',
    theme: 'aurora',
    build: () =>
      makeDoc({
        title: '2027 年度目标',
        theme: 'aurora',
        layout: 'mindmap',
        root: n('2027 · 成为更好的自己', [
          n('事业成长', [n('主导一个完整项目'), n('建立个人方法论'), n('每月输出一篇复盘')]),
          n('身心健康', [n('每周运动 3 次'), n('23:30 前入睡'), n('完成一次半程马拉松')]),
          n('关系与家人', [n('每月一次家庭日'), n('每季度看望老朋友')]),
          n('财务规划', [n('建立 6 个月应急金'), n('年度储蓄率 35%')]),
          n('兴趣探索', [n('学会一项新技能'), n('完成 12 本书的阅读')]),
        ]),
      }),
  },
  {
    id: 'okr',
    name: '季度 OKR 对齐',
    en: 'OKR Alignment',
    category: '规划',
    description: '目标、关键结果与关键举措层层对齐。',
    layout: 'tree',
    theme: 'fjord',
    build: () =>
      makeDoc({
        title: '季度 OKR 对齐',
        theme: 'fjord',
        layout: 'tree',
        root: n('O1 · 打造令人愉悦的写作体验', [
          n('KR1 · 新手激活率 ≥ 55%', [n('重做首次引导'), n('精简初始模板')]),
          n('KR2 · 周活跃留存 ≥ 42%', [n('上线回顾提醒'), n('打磨离线同步')]),
          n('KR3 · NPS ≥ 60', [n('每月 8 场用户访谈'), n('建立反馈闭环')]),
          n('关键举措', [n('设计冲刺 · 2 月'), n('灰度发布 · 3 月'), n('复盘迭代 · 每两周')]),
        ]),
      }),
  },
  {
    id: 'requirement',
    name: '需求拆解工作坊',
    en: 'Requirement Breakdown',
    category: '组织',
    description: '从用户价值到验收标准，完整拆解一个需求。',
    layout: 'org-down',
    theme: 'dune',
    build: () =>
      makeDoc({
        title: '需求拆解工作坊',
        theme: 'dune',
        layout: 'org-down',
        root: n('需求拆解', [
          n('用户价值', [n('目标用户'), n('核心痛点'), n('期望收益')]),
          n('功能范围', [n('必须有'), n('应该有'), n('暂不做')]),
          n('交互流程', [n('入口与触发'), n('主路径'), n('异常与空状态')]),
          n('技术方案', [n('数据模型'), n('接口设计'), n('性能与安全')]),
          n('验收标准', [n('功能验收'), n('体验走查'), n('数据指标')], { markers: ['check'] }),
        ]),
      }),
  },
  {
    id: 'travel',
    name: '旅行计划',
    en: 'Trip Planner',
    category: '经典',
    description: '行前准备、每日行程与预算，一张图搞定。',
    layout: 'mindmap',
    theme: 'celadon',
    build: () =>
      makeDoc({
        title: '旅行计划 · 京都五日',
        theme: 'celadon',
        layout: 'mindmap',
        root: n('京都五日', [
          n('行前准备', [n('护照与签证'), n('机票 · 4 月 3 日'), n('住宿 · 四条河原町'), n('eSIM 与交通卡')], { markers: ['check'] }),
          n('每日行程', [n('Day 1 · 鸭川散步'), n('Day 2 · 清水寺与二年坂'), n('Day 3 · 岚山竹林'), n('Day 4 · 美术馆与町屋'), n('Day 5 · 买手信返程')]),
          n('想去的地方', [n('茑屋书店'), n('哲学之道'), n('锦市场')]),
          n('美食清单', [n('汤豆腐'), n('抹茶下午茶'), n('居酒屋一晚')], { markers: ['heart'] }),
          n('预算与备忘', [n('人均预算 ¥9,000'), n('留出 15% 弹性空间')]),
        ]),
      }),
  },
];

export const TEMPLATE_MAP = Object.fromEntries(TEMPLATES.map((t) => [t.id, t]));

export function buildTemplate(id) {
  const tpl = TEMPLATE_MAP[id];
  if (!tpl) return null;
  return tpl.build();
}
