<template>
  <div class="tab-panel" :class="{ active: state.activeTab === 'tree' }" id="panel-tree">
    <div class="tree-toolbar">
      <button class="mini-btn" id="btnExpandAll" @click="expandAll">全部展开</button>
      <button class="mini-btn" id="btnCollapseAll" @click="collapseAll">全部折叠</button>
      <input type="text" id="treeSearch" placeholder="搜索树节点..." class="mini-btn" style="padding:5px 8px;" v-model="searchInput" />
      <span id="treeSearchCount" style="color:var(--gutter-fg);font-size:12px;">{{ countText }}</span>
      <button class="mini-btn" @click="prevMatch" :disabled="matchIds.length === 0">↑</button>
      <button class="mini-btn" @click="nextMatch" :disabled="matchIds.length === 0">↓</button>
    </div>
    <div v-if="currentData === null || currentData === undefined" id="treeView">
      <div class="empty">无数据，请输入合法 JSON</div>
    </div>
    <VirtualTree v-else :items="flatNodes" :estimate-height="estimateRowHeight" id="treeView" ref="vtEl">
      <template #default="{ item }">
        <div
          class="tree-row"
          :class="{ 'current-match': currentMatchId === item.id, 'search-match': searchMatchIds.has(item.id) }"
          :style="{ paddingLeft: item.depth * 22 + 'px' }"
          :title="'路径: ' + item.id"
          @contextmenu.prevent="onRowContext($event, item)"
        >
          <span class="tree-toggle" @click.stop="toggleNode(item)">{{ toggleSymbol(item) }}</span>
          <template v-if="item.key !== null && item.key !== undefined">
            <textarea
              v-if="isEditingKey(item)"
              v-focus
              class="tree-edit-input"
              rows="1"
              v-model="editingText"
              @input="autoResizeEdit"
              @blur="commitKey(item)"
              @keydown="onEditKeydown($event, 'key', item)"
            ></textarea>
            <span v-else class="tree-key" title="双击编辑键名" @dblclick.stop="startEditKey(item)" v-html="keyDisplayHtml(item)"></span>
          </template>
          <template v-else-if="item.depth === 0">
            <span class="tree-root-label">$</span>
          </template>
          <span v-if="item.key !== null && item.key !== undefined || item.depth === 0">: </span>
          <template v-if="isExpandable(item)">
            <span class="tree-value" :class="'type-' + item.type" v-html="valueDisplayHtml(item)"></span>
          </template>
          <template v-else>
            <textarea
              v-if="isEditingValue(item)"
              v-focus
              class="tree-edit-input"
              rows="1"
              v-model="editingText"
              @input="autoResizeEdit"
              @blur="commitValue(item)"
              @keydown="onEditKeydown($event, 'value', item)"
            ></textarea>
            <span
              v-else-if="item.type === 'string'"
              class="tree-value type-string"
              title="双击编辑值"
              @dblclick.stop="startEditValue(item)"
              v-html="stringValueHtml(item)"
            ></span>
            <span
              v-else
              class="tree-value"
              :class="'type-' + item.type"
              title="双击编辑值"
              @dblclick.stop="startEditValue(item)"
              v-html="valueDisplayHtml(item)"
            ></span>
          </template>
          <span class="type-badge" :class="'type-' + item.type" title="单击复制JSONPath" @click.stop="onBadgeClick(item)">{{ item.type }}</span>
        </div>
      </template>
    </VirtualTree>
  </div>
</template>

<script lang="ts">
import { defineComponent, ref, computed, watch, reactive, nextTick } from 'vue'
import VirtualTree from './VirtualTree.vue'
import { state, currentData, treeEditKey, treeEditValue, treeAddChild, treeDeleteNode } from '../store'
import type { PathSeg, TreeFlatNode } from '../types'
import { getType, pathToStr, linkify, currentIndentStr, copyText, debounce, escapeHtml, markSegmentHtml } from '../utils'
import { toast, showContextMenu } from '../ui'

/* 根据内容自动设置 textarea 高度：先归零再用 scrollHeight（含边框）撑开，
   配合 overflow:hidden 让编辑框完整显示多行内容、不出现内部滚动条 */
function autoGrowTextarea(el: HTMLTextAreaElement): void {
  el.style.height = 'auto'
  const border = el.offsetHeight - el.clientHeight
  el.style.height = (el.scrollHeight + border) + 'px'
}

const editGrowRegistry = new WeakMap<HTMLTextAreaElement, { ro: ResizeObserver; w: number }>()

export default defineComponent({
  name: 'TreePanel',
  components: { VirtualTree },
  directives: {
    focus: {
      mounted(el: HTMLTextAreaElement) {
        el.focus()
        el.select()
        autoGrowTextarea(el)
        // flex 布局的最终宽度可能在 mounted 之后才确定，下一帧按最终宽度再撑一次，
        // 避免首屏按“过宽”测量导致高度偏矮、内容被 overflow:hidden 裁掉
        requestAnimationFrame(() => {
          autoGrowTextarea(el)
          const s = editGrowRegistry.get(el)
          if (s) s.w = el.clientWidth
        })
        // 宽度变化（拖动分隔条/窗口缩放/布局变化）时重新撑高；只在宽度变化时触发，避免高度变化死循环
        const state = { ro: null as unknown as ResizeObserver, w: el.clientWidth }
        state.ro = new ResizeObserver(() => {
          if (state.w !== el.clientWidth) {
            state.w = el.clientWidth
            autoGrowTextarea(el)
          }
        })
        state.ro.observe(el)
        editGrowRegistry.set(el, state)
      },
      unmounted(el: HTMLTextAreaElement) {
        const s = editGrowRegistry.get(el)
        if (s) { s.ro.disconnect(); editGrowRegistry.delete(el) }
      }
    }
  },
  setup() {
    const searchInput = ref('')
    /* 展开状态用普通 Map + 版本号驱动：reactive Map 对"从未读取过的 key"做 set 不会触发
       依赖重算（如全折叠状态下展开深层节点），显式版本号保证任何修改都刷新 flatNodes */
    const expandedMap = new Map<string, boolean>()
    const expandedVersion = ref(0)
    function bumpExpand(): void {
      expandedVersion.value++
    }
    const searchMatchIds = reactive(new Set<string>())
    const matchIds = ref<string[]>([])
    const matchPathMap = reactive(new Map<string, PathSeg[]>())
    const currentMatchIndex = ref(0)
    const editingId = ref<string | null>(null)
    const editingField = ref<'key' | 'value'>('key')
    const editingText = ref('')
    const vtEl = ref<InstanceType<typeof VirtualTree> | null>(null)

    const currentMatchId = computed(() => {
      if (matchIds.value.length === 0) return ''
      return matchIds.value[currentMatchIndex.value] || ''
    })

    function isExpanded(id: string): boolean {
      return expandedMap.has(id) ? (expandedMap.get(id) as boolean) : true
    }

    function flatten(data: unknown, all: boolean): TreeFlatNode[] {
      const nodes: TreeFlatNode[] = []
      function walk(value: unknown, key: string | number | null, path: PathSeg[], depth: number) {
        const type = getType(value)
        const id = pathToStr(path)
        const expandable = type === 'object' || type === 'array'
        const childCount = expandable
          ? type === 'object'
            ? Object.keys(value as object).length
            : (value as unknown[]).length
          : 0
        const expanded = expandable ? isExpanded(id) : false
        let displayText = ''
        if (key !== null && key !== undefined) {
          displayText += (state.quoteKeys ? '"' + String(key) + '"' : String(key)) + ': '
        } else if (depth === 0) {
          displayText += '$: '
        }
        if (expandable) {
          displayText += type === 'object' ? '{' + childCount + '}' : '[' + childCount + ']'
        } else if (type === 'string') {
          displayText += '"' + String(value) + '"'
        } else {
          displayText += String(value)
        }
        displayText += ' ' + type
        nodes.push({
          id,
          path,
          key: key === null ? null : (key as string),
          value,
          type,
          depth,
          expandable,
          expanded,
          hasChildren: expandable && childCount > 0,
          childCount,
          displayText
        })
        if (expandable && (all || expanded)) {
          if (type === 'object') {
            for (const k in value as object) walk((value as any)[k], k, path.concat(k), depth + 1)
          } else {
            ;(value as unknown[]).forEach((v, i) => walk(v, i, path.concat(i), depth + 1))
          }
        }
      }
      walk(data, null, [], 0)
      return nodes
    }

    const flatNodes = computed<TreeFlatNode[]>(() => {
      expandedVersion.value
      if (currentData.value === null || currentData.value === undefined) return []
      return flatten(currentData.value, false)
    })

    watch(currentData, () => {
      expandedMap.clear()
      bumpExpand()
      searchMatchIds.clear()
      matchPathMap.clear()
      matchIds.value = []
    })

    const countText = computed(() => {
      if (!matchIds.value.length) return ''
      return (currentMatchIndex.value + 1) + '/' + matchIds.value.length
    })

    /* 构建搜索文本：只包含 key + value，不包含 {3}/[5] 数量徽章和 type */
    function nodeSearchText(node: TreeFlatNode): string {
      let text = ''
      if (node.key !== null && node.key !== undefined) {
        text += String(node.key)
      }
      if (!node.expandable) {
        text += ' ' + String(node.value)
      }
      return text
    }

    function doTreeSearch(query: string): void {
      searchMatchIds.clear()
      matchPathMap.clear()
      matchIds.value = []
      if (!query) {
        state.treeSearchCount = 0
        return
      }
      if (currentData.value === null || currentData.value === undefined) {
        state.treeSearchCount = 0
        return
      }
      const lower = query.toLowerCase()
      const all = flatten(currentData.value, true)
      const matched: string[] = []
      for (const node of all) {
        const searchText = nodeSearchText(node)
        if (searchText.toLowerCase().indexOf(lower) >= 0) {
          searchMatchIds.add(node.id)
          matched.push(node.id)
          matchPathMap.set(node.id, node.path)
          /* 自动展开父节点（含根节点 '$'，即 i=0 的空前缀） */
          let expandedAny = false
          for (let i = 0; i < node.path.length; i++) {
            const k = pathToStr(node.path.slice(0, i))
            if (!isExpanded(k)) { expandedMap.set(k, true); expandedAny = true }
          }
          if (expandedAny) bumpExpand()
        }
      }
      matchIds.value = matched
      state.treeSearchCount = matched.length
      if (matched.length > 0) {
        currentMatchIndex.value = 0
        /* 等待 flatNodes 重算后平滑滚动到第一个匹配项并标记 */
        nextTick(() => {
          scrollToCurrentMatch()
        })
      }
    }

    /* 输入防抖后执行树搜索，与格式化文本页搜索行为一致 */
    const debouncedTreeSearch = debounce(doTreeSearch, 200)
    watch(searchInput, (q) => { debouncedTreeSearch(q) })


    /* 展开到匹配节点的父链（父链被折叠时匹配行不在 flatNodes 中，含根节点 '$'） */
    function expandPathTo(id: string): void {
      const path = matchPathMap.get(id)
      if (!path) return
      let changed = false
      for (let i = 0; i < path.length; i++) {
        const k = pathToStr(path.slice(0, i))
        if (!isExpanded(k)) { expandedMap.set(k, true); changed = true }
      }
      if (changed) bumpExpand()
    }

    function scrollToCurrentMatch(): void {
      const id = currentMatchId.value
      if (!id) return
      nextTick(() => {
        const vt = vtEl.value
        if (!vt) return
        if (vt.scrollToItem((it: TreeFlatNode) => it.id === id)) return
        /* 行当前不可见（父链被折叠）：展开父链后重试平滑定位 */
        expandPathTo(id)
        nextTick(() => {
          vtEl.value?.scrollToItem((it: TreeFlatNode) => it.id === id)
        })
      })
    }

    function nextMatch(): void {
      if (matchIds.value.length === 0) return
      currentMatchIndex.value = (currentMatchIndex.value + 1) % matchIds.value.length
      scrollToCurrentMatch()
    }

    function prevMatch(): void {
      if (matchIds.value.length === 0) return
      currentMatchIndex.value = (currentMatchIndex.value - 1 + matchIds.value.length) % matchIds.value.length
      scrollToCurrentMatch()
    }

    function estimateRowHeight(item: TreeFlatNode, contentWidth: number): number {
      // 编辑态：编辑框(textarea)会随内容撑高，按编辑文本重新估算一个偏保守(偏大)的行高，
      // 使虚拟列表为编辑行预留足够高度，避免下方行按旧 top 覆盖编辑框下半部分导致内容“丢失”。
      // （此处读取 editingId/editingText 响应式 ref，使 VirtualTree 的行高计算随编辑实时刷新）
      if (editingId.value === item.id) {
        const etext = editingText.value || ''
        let w = 0
        let newlines = 0
        for (let i = 0; i < etext.length; i++) {
          const code = etext.charCodeAt(i)
          if (code === 10) { newlines++; w = 0; continue }
          w += code > 0xff ? 13 : 7.8
        }
        const avail = Math.max(contentWidth - item.depth * 22 - 120, 40)
        const lines = Math.max(1, Math.ceil(w / avail)) + newlines
        // textarea 实际行高 20px，这里用 22px + 额外内边距，保证估算 >= 实际高度
        return lines * 22 + 12
      }
      const text = item.displayText
      if (!text) return 26
      let w = 0
      let newlines = 0
      for (let i = 0; i < text.length; i++) {
        const code = text.charCodeAt(i)
        if (code === 10) { newlines++; w = 0; continue }
        w += code > 0xff ? 13 : 7.8
      }
      const avail = Math.max(contentWidth - item.depth * 22 - 80, 60)
      const lines = Math.max(1, Math.ceil(w / avail)) + newlines
      return lines * 22 + 4
    }

    function toggleNode(item: TreeFlatNode): void {
      if (!item.expandable) return
      const cur = isExpanded(item.id)
      expandedMap.set(item.id, !cur)
      bumpExpand()
    }

    function expandAll(): void {
      expandedMap.clear()
      bumpExpand()
    }

    function collapseAll(): void {
      if (currentData.value === null || currentData.value === undefined) return
      const all = flatten(currentData.value, true)
      let changed = false
      for (const n of all) {
        if (n.expandable && isExpanded(n.id)) { expandedMap.set(n.id, false); changed = true }
      }
      if (changed) bumpExpand()
    }

    function toggleSymbol(item: TreeFlatNode): string {
      if (!item.expandable) return ''
      return item.expanded ? '▼' : '▶'
    }

    function isExpandable(item: TreeFlatNode): boolean {
      return item.expandable
    }

    function keyDisplay(item: TreeFlatNode): string {
      const k = String(item.key)
      return state.quoteKeys ? '"' + k + '"' : k
    }

    function valueText(item: TreeFlatNode): string {
      if (item.type === 'object') return '{' + item.childCount + '}'
      if (item.type === 'array') return '[' + item.childCount + ']'
      if (item.type === 'string') return '"' + String(item.value) + '"'
      return String(item.value)
    }

    function linkifiedString(item: TreeFlatNode): string {
      return linkify(String(item.value), state.urlToggle)
    }

    /* 搜索标记：在文本中用 <mark> 包裹匹配内容，当前匹配加 current 类 */
    function isCurrentRow(item: TreeFlatNode): boolean {
      return currentMatchId.value === item.id
    }

    /* 对纯文本段做转义 + 搜索 mark（基于原始文本位置分割，不会破坏 HTML 标签） */
    function markHtml(text: string, isCurrent: boolean): string {
      return markSegmentHtml(text, searchInput.value.trim(), isCurrent)
    }

    function keyDisplayHtml(item: TreeFlatNode): string {
      const k = String(item.key)
      const display = state.quoteKeys ? '"' + k + '"' : k
      return markHtml(display, isCurrentRow(item))
    }

    function valueDisplayHtml(item: TreeFlatNode): string {
      if (item.type === 'object') return escapeHtml('{' + item.childCount + '}')
      if (item.type === 'array') return escapeHtml('[' + item.childCount + ']')
      return markHtml(String(item.value), isCurrentRow(item))
    }

    function stringValueHtml(item: TreeFlatNode): string {
      const isCurrent = isCurrentRow(item)
      /* linkify 的纯文本段（含 URL 显示文本）统一走 markHtml，URL 标签结构不受搜索词影响 */
      return '&quot;' + linkify(String(item.value), state.urlToggle, (seg: string) => markHtml(seg, isCurrent)) + '&quot;'
    }

    async function onBadgeClick(item: TreeFlatNode): Promise<void> {
      await copyText(item.id)
      toast('已复制')
    }

    function onRowContext(ev: MouseEvent, item: TreeFlatNode): void {
      const items: Array<{ label?: string; sep?: boolean; action?: () => void }> = []
      items.push({
        label: '复制路径',
        action: async () => {
          await copyText(pathToStr(item.path))
          toast('已复制')
        }
      })
      if (item.key !== null && item.key !== undefined) {
        items.push({
          label: '复制键',
          action: async () => {
            await copyText(String(item.key))
            toast('已复制')
          }
        })
      }
      items.push({
        label: '复制值(JSON)',
        action: async () => {
          const val = item.type === 'string'
            ? String(item.value)
            : JSON.stringify(item.value, null, currentIndentStr(state.indent))
          await copyText(val)
          toast('已复制')
        }
      })
      if (item.type === 'object' || item.type === 'array') {
        items.push({ sep: true })
        items.push({
          label: '复制当前对象完整内容',
          action: async () => {
            await copyText(JSON.stringify(item.value, null, currentIndentStr(state.indent)))
            toast('已复制')
          }
        })
        items.push({ label: '添加子节点', action: () => treeAddChild(item.path, item.type) })
      }
      if (item.path.length > 0) {
        items.push({ sep: true })
        items.push({ label: '删除节点', action: () => treeDeleteNode(item.path) })
      }
      showContextMenu(ev.pageX, ev.pageY, items)
    }

    function isEditingKey(item: TreeFlatNode): boolean {
      return editingId.value === item.id && editingField.value === 'key'
    }

    function isEditingValue(item: TreeFlatNode): boolean {
      return editingId.value === item.id && editingField.value === 'value'
    }

    function startEditKey(item: TreeFlatNode): void {
      editingId.value = item.id
      editingField.value = 'key'
      editingText.value = String(item.key)
    }

    function startEditValue(item: TreeFlatNode): void {
      editingId.value = item.id
      editingField.value = 'value'
      const oldVal = item.value
      editingText.value = typeof oldVal === 'string' ? oldVal : JSON.stringify(oldVal)
    }

    function commitKey(item: TreeFlatNode): void {
      if (editingId.value !== item.id || editingField.value !== 'key') return
      const nk = editingText.value
      const oldKey = String(item.key)
      editingId.value = null
      if (nk === oldKey || nk === '') return
      treeEditKey(item.path, oldKey, nk)
    }

    function commitValue(item: TreeFlatNode): void {
      if (editingId.value !== item.id || editingField.value !== 'value') return
      const v = editingText.value
      editingId.value = null
      treeEditValue(item.path, v)
    }

    function cancelEdit(): void {
      editingId.value = null
    }

    /* 编辑框输入时随内容撑高 */
    function autoResizeEdit(e: Event): void {
      autoGrowTextarea(e.target as HTMLTextAreaElement)
    }

    /* 编辑框键盘交互：Ctrl/Cmd+Enter 提交；Enter / Shift+Enter 换行；Esc 取消。
       （失焦也会提交，见模板 @blur；不使用裸 Enter 提交，确保可输入多行内容） */
    function onEditKeydown(e: KeyboardEvent, field: 'key' | 'value', item: TreeFlatNode): void {
      if (e.key === 'Escape') {
        e.preventDefault()
        cancelEdit()
        return
      }
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault()
        if (field === 'key') commitKey(item)
        else commitValue(item)
      }
    }

    return {
      state,
      currentData,
      flatNodes,
      searchInput,
      countText,
      searchMatchIds,
      matchIds,
      currentMatchId,
      editingText,
      vtEl,
      estimateRowHeight,
      toggleNode,
      expandAll,
      collapseAll,
      toggleSymbol,
      isExpandable,
      keyDisplay,
      keyDisplayHtml,
      valueText,
      valueDisplayHtml,
      stringValueHtml,
      linkifiedString,
      onBadgeClick,
      onRowContext,
      isEditingKey,
      isEditingValue,
      startEditKey,
      startEditValue,
      commitKey,
      commitValue,
      cancelEdit,
      autoResizeEdit,
      onEditKeydown,
      nextMatch,
      prevMatch
    }
  }
})
</script>
