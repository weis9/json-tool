# JSON 在线解析校验工具（Vue 3 重构版）

全功能 JSON 在线解析、验证、格式化、树形可视化的单页 Web 应用。
本版本为技术栈重构版，功能与原单文件版本 1:1 完整一致。

## 技术栈

- **构建**：Vite 5 + Vue 3 + TypeScript（严格模式，vue-tsc 校验）
- **编辑器**：CodeMirror 6 + @codemirror/lang-json（行号、语法高亮、错误行标记、Tab 缩进）
- **解析校验**：@prantlf/jsonlint（语法校验、错误行列定位）
- **Schema 校验**：ajv（allErrors 模式，错误路径以 `$.a.b[0]` 形式输出）
- **JSONPath**：jsonpath-plus
- **结构化 Diff**：json-diff-kit（Differ，双栏增/删/改高亮）
- **树形渲染**：虚拟滚动（自研 VirtualTree 组件，二分定位可视区、折行估算行高，超大文档仅渲染可视行）
- **Worker**：独立 ES Worker 承载重计算（解析、格式化、压缩、Diff、JSONPath、Mock、Schema、排序、去重、合并）
- **本地存储**：localStorage（键名 `json-tool-history` / `json-tool-retention`，与旧版数据互通）
- **UI**：原版 CSS/DOM 结构 1:1 迁移，无组件库，深浅色主题

## 功能特性

### 核心功能
- JSON 实时校验，精准标注错误行号/列号
- JSON 格式化（2/4/Tab 缩进）、压缩
- 转义/去转义
- 树形视图：展开折叠、路径复制、双击编辑键值、右键菜单、增删节点
- URL 可点击跳转开关
- 类型分色高亮
- 复制、清空、示例填充、搜索高亮
- 下载 .json、上传本地文件
- 浅色/深色主题切换
- 统计信息（对象数/数组长度/键值对/字符数）
- localStorage 历史记录（可配置保留时间）

### 扩展功能
- JSONPath 查询
- JSON Schema 校验 + 自动生成
- JSON Diff 对比（增删改高亮）
- 按键名排序
- 数组对象去重
- 浅合并/深合并
- Mock 随机生成测试 JSON

### 界面特点
- 左右分栏，可拖拽调整大小
- 响应式适配电脑/平板
- 美化滚动条，跟随主题
- 错误红色标记，成功绿色提示

## 使用方法

```bash
npm install
npm run dev        # 开发模式
npm run build      # 生产构建（含类型检查）
npm run preview    # 预览生产构建
npm run test       # 单元测试（vitest）
```

无需后端与外部服务，构建产物为纯静态文件，可部署到任意静态托管。
原单文件版本保留在 `legacy/index-standalone.html`，浏览器直接打开即可使用。

## 目录结构

```
├── index.html                    # Vite 入口
├── legacy/index-standalone.html  # 原单文件版本（保留参考）
├── src/
│   ├── main.ts                # 应用入口
│   ├── App.vue                # 主布局（工具栏/分栏/标签页/状态栏）
│   ├── store.ts               # 全局状态与业务动作
│   ├── utils.ts               # 高亮/linkify/path 等核心工具（1:1 迁移）
│   ├── ui.ts                  # Toast/模态框/右键菜单状态
│   ├── constants.ts           # 示例 JSON 与存储键名
│   ├── types.ts               # 类型定义
│   ├── workers/json.worker.ts # Worker：解析/格式化/Diff/JSONPath/Mock/Schema 等
│   ├── composables/useJsonWorker.ts  # Worker RPC 封装
│   ├── styles/main.css        # 原版 CSS 全量迁移
│   └── components/            # 编辑器与七个功能面板组件
└── tests/                     # vitest 单元测试
```

## 与原版的差异说明

- 原 `textarea` 简易编辑器 → CodeMirror 6（行号/高亮/错误行标记由编辑器承担，交互一致）
- 原行级 Diff → json-diff-kit 结构化 Diff（双栏展示，增/删/改语义与原版一致）
- 树形视图引入虚拟滚动，超大 JSON（数千节点）仍流畅，DOM 结构与样式类名保持兼容
- `vue-virtual-scroller` 在 Vue 3.5 下存在 DOM 回收缺陷（新旧版本均复现），故采用自研轻量虚拟滚动组件
