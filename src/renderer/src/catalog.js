// Layout & style catalog shared by the UI, document normalization and the layout engine.

export const LAYOUTS = [
  { id: 'mindmap', name: '经典导图', en: 'Mind Map', group: '经典', desc: '中心向两侧自然发散，适合绝大多数场景', line: 'curve' },
  { id: 'logic-right', name: '向右逻辑', en: 'Logic Right', group: '逻辑', desc: '单侧向右展开，适合清单、纪要与大纲', line: 'curve' },
  { id: 'logic-left', name: '向左逻辑', en: 'Logic Left', group: '逻辑', desc: '单侧向左展开，与向右逻辑镜像', line: 'curve' },
  { id: 'org-down', name: '组织架构', en: 'Org Chart', group: '组织', desc: '自上而下，折线连接，适合层级与职责', line: 'elbow' },
  { id: 'org-up', name: '向上组织', en: 'Org Up', group: '组织', desc: '自下而上汇聚，适合支撑与归因', line: 'elbow' },
  { id: 'tree', name: '树形图', en: 'Tree Chart', group: '组织', desc: '自上而下，曲线连接的卡片分支', line: 'curve' },
  { id: 'timeline', name: '时间轴', en: 'Timeline', group: '规划', desc: '沿水平轴展开阶段与里程碑', line: 'curve' },
  { id: 'fishbone', name: '鱼骨图', en: 'Fishbone', group: '分析', desc: '围绕结果，从多个维度归因', line: 'curve' },
  { id: 'brace', name: '括号图', en: 'Brace Map', group: '分析', desc: '用大括号表达整体与部分', line: 'curve' },
  { id: 'radial', name: '环状放射', en: 'Radial Map', group: '创意', desc: '从中心向四周均匀放射，适合发散联想', line: 'curve' },
];

export const LAYOUT_MAP = Object.fromEntries(LAYOUTS.map((l) => [l.id, l]));
export const LAYOUT_IDS = LAYOUTS.map((l) => l.id);

export const LINE_STYLES = [
  { id: 'auto', name: '默认', desc: '跟随版式' },
  { id: 'curve', name: '曲线', desc: '柔和流畅' },
  { id: 'straight', name: '直线', desc: '干练直接' },
  { id: 'elbow', name: '折线', desc: '理性精确' },
];

export const SHAPES = [
  { id: 'auto', name: '自动' },
  { id: 'rounded', name: '圆角' },
  { id: 'pill', name: '胶囊' },
  { id: 'rect', name: '矩形' },
  { id: 'underline', name: '下划线' },
  { id: 'plain', name: '无框' },
];

export const DENSITIES = [
  { id: 0.82, name: '紧凑' },
  { id: 1, name: '标准' },
  { id: 1.22, name: '舒展' },
];
