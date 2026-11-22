<template>
  <div class="tab-panel" :class="{ active: state.activeTab === 'help' }" id="panel-help">
    <div class="help-content">
      <h3>校验 / 格式化 / 压缩</h3>
      <ul>
        <li>实时校验 JSON 语法，错误信息显示在右侧"校验信息"标签页中，并标注错误行号与列号。</li>
        <li>一键美化（格式化）或压缩 JSON。</li>
        <li><code>给key加引号</code>开关：开启后树形视图和格式化文本中键名显示双引号，同时支持解析无引号键名的 JS 对象字面量。</li>
      </ul>
      <h3>转义 / 去转义</h3>
      <p>将文本转为 JSON 字符串转义形式，或反向还原。</p>
      <h3>树形视图</h3>
      <ul>
        <li>展开/折叠节点，悬停查看路径，单击复制 JSONPath。</li>
        <li>双击键名或值可编辑。</li>
        <li>右键弹出菜单（复制对象、添加/删除节点）。</li>
      </ul>
      <h3>URL 可点击跳转</h3>
      <p>开启后字符串中的 http/https 链接可点击在新标签打开。</p>
      <h3>搜索</h3>
      <p>在树视图或格式化文本中高亮匹配项。</p>
      <h3>JSONPath</h3>
      <p>支持 <code>$</code> <code>.key</code> <code>['key']</code> <code>[0]</code> <code>[*]</code> <code>..key</code> <code>..*</code>。</p>
      <h3>Diff 对比</h3>
      <p>双输入框对比两段 JSON，高亮新增/删除/修改。</p>
      <h3>工具箱</h3>
      <ul>
        <li>Schema 生成与校验</li>
        <li>按键名排序</li>
        <li>数组去重</li>
        <li>浅/深合并</li>
        <li>Mock 随机生成</li>
      </ul>
      <h3>历史记录</h3>
      <p>点击左上角"📜 历史"按钮展开历史面板。可选择保留时间（不记录/1小时/24小时/7天/30天）。输入合法 JSON 后自动保存，点击历史条目可恢复，支持单条删除和全部删除。</p>
      <h3>键盘快捷键</h3>
      <ul>
        <li><code>Ctrl+Enter</code>：校验 JSON 并跳转到校验信息</li>
        <li><code>Ctrl+Shift+F</code>：格式化</li>
        <li><code>Ctrl+S</code>：下载 JSON 文件</li>
        <li><code>Ctrl+I</code>：压缩</li>
        <li><code>Ctrl+K</code>：清空</li>
      </ul>
      <h3>拖拽上传</h3>
      <p>将 <code>.json</code> 文件直接拖拽到页面任意位置即可加载。</p>
      <h3>面板调整</h3>
      <p>左右面板中间有可拖拽分隔条，按住拖动可调整面板宽度。内容超出时自动换行。</p>
      <h3>上传 / 下载 / 主题</h3>
      <p>读取本地 .json 文件、下载格式化结果、切换深浅色主题。</p>
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent } from 'vue'
import { state } from '../store'

export default defineComponent({
  name: 'HelpPanel',
  setup() {
    return { state }
  }
})
</script>
