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
          :class="{ 'current-match': currentMatchId === item.id }"
          :style="{ paddingLeft: item.depth * 22 + 'px' }"
          :title="'路径: ' + item.id"
          @contextmenu.prevent="onRowContext($event, item)"
        >
          <span class="tree-toggle" @click.stop="toggleNode(item)">{{ toggleSymbol(item) }}</span>
          <template v-if="item.key !== null && item.key !== undefined">
            <input
              v-if="isEditingKey(item)"
              v-focus
              class="tree-edit-input"
              v-model="editingText"
              @blur="commitKey(item)"
              @keydown.enter.prevent="commitKey(item)"
              @keydown.esc.prevent="cancelEdit"
            />
            <span v-else class="tree-key" title="双击编辑键名" @dblclick.stop="startEditKey(item)">{{ keyDisplay(item) }}</span>
          </template>
          <template v-else-if="item.depth === 0">
            <span class="tree-root-label">$</span>
          </template>
          <span v-if="item.key !== null && item.key !== undefined || item.depth === 0">: </span>
          <template v-if="isExpandable(item)">
            <span class="tree-value" :class="'type-' + item.type">{{ valueText(item) }}</span>
          </template>
          <template v-else>
            <input
              v-if="isEditingValue(item)"
              v-focus
              class="tree-edit-input"
              v-model="editingText"
              @blur="commitValue(item)"
              @keydown.enter.prevent="commitValue(item)"
              @keydown.esc.prevent="cancelEdit"
            />
            <span
              v-else-if="item.type === 'string'"
              class="tree-value type-string"
              title="双击编辑值"
              @dblclick.stop="startEditValue(item)"
              v-html="'&quot;' + linkifiedString(item) + '&quot;'"
            ></span>
            <span
              v-else
              class="tree-value"
              :class="'type-' + item.type"
              title="双击编辑值"
              @dblclick.stop="startEditValue(item)"
            >{{ valueText(item) }}</span>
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
import { getType, pathToStr, linkify, currentIndentStr, copyText, debounce, escapeRegex } from '../utils'
import { toast, showContextMenu } from '../ui'

export default defineComponent({
  name: 'TreePanel',
  components: { VirtualTree },
  directives: {
    focus: {
      mounted(el: HTMLInputElement) {
        el.focus()
        el.select()
      }
    }
  },
  setup() {
    const searchInput = ref('')
    const expandedMap = reactive(new Map<string, boolean>())
    const searchMatchIds = reactive(new Set<string>())
    const matchIds = ref<string[]>([])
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
      if (currentData.value === null || currentData.value === undefined) return []
      return flatten(currentData.value, false)
    })

    watch(currentData, () => {
      expandedMap.clear()
      searchMatchIds.clear()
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
          /* 自动展开父节点 */
          for (let i = 1; i < node.path.length; i++) {
            expandedMap.set(pathToStr(node.path.slice(0, i)), true)
          }
        }
      }
      matchIds.value = matched
      state.treeSearchCount = matched.length
      if (matched.length > 0) {
        currentMatchIndex.value = 0
        /* 等待 flatNodes 重算后滚动到第一个匹配项并标记 */
        nextTick(() => {
          vtEl.value?.scrollToItem((it: TreeFlatNode) => it.id === matchIds.value[0])
          nextTick(() => markTreeSearchInDOM())
        })
      } else {
        nextTick(() => markTreeSearchInDOM())
      }
    }

    /* DOM 标记搜索：在可见的匹配行中用 <mark> 包裹匹配文本，当前匹配加 current 类 */
    function markTreeSearchInDOM(): void {
      const container = document.getElementById('treeView')
      if (!container) return
      /* 清除旧标记 */
      container.querySelectorAll('mark').forEach((m) => {
        const text = document.createTextNode(m.textContent || '')
        m.parentNode?.replaceChild(text, m)
      })
      container.normalize()

      const query = searchInput.value.trim()
      if (!query || matchIds.value.length === 0) return

      const re = new RegExp(escapeRegex(query), 'gi')
      const curId = currentMatchId.value

      /* 遍历可见的匹配行 */
      const rows = container.querySelectorAll('.tree-row')
      rows.forEach((row) => {
        const el = row as HTMLElement
        const rowId = el.title.replace('路径: ', '')
        const isMatch = searchMatchIds.has(rowId)
        if (!isMatch) return
        const isCurrent = rowId === curId

        const walker = document.createTreeWalker(row, NodeFilter.SHOW_TEXT, {
          acceptNode(node) {
            const p = node.parentElement
            if (!p) return NodeFilter.FILTER_REJECT
            /* 跳过 type-badge、toggle、编辑输入框 */
            if (p.classList.contains('type-badge') || p.classList.contains('tree-toggle') || p.classList.contains('tree-edit-input')) {
              return NodeFilter.FILTER_REJECT
            }
            return NodeFilter.FILTER_ACCEPT
          }
        })
        const nodes: Text[] = []
        while (walker.nextNode()) nodes.push(walker.currentNode as Text)
        nodes.forEach((tn) => {
          const text = tn.nodeValue || ''
          re.lastIndex = 0
          if (!re.test(text)) return
          re.lastIndex = 0
          const frag = document.createDocumentFragment()
          let last = 0
          let m: RegExpExecArray | null
          while ((m = re.exec(text)) !== null) {
            if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)))
            const mark = document.createElement('mark')
            mark.textContent = m[0]
            if (isCurrent) mark.classList.add('current')
            frag.appendChild(mark)
            last = m.index + m[0].length
          }
          if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)))
          tn.parentNode?.replaceChild(frag, tn)
        })
      })
    }
    const debouncedTreeSearch = debounce(doTreeSearch, 200)
    watch(searchInput, (query) => {
      if (!query) { doTreeSearch(''); return }
      debouncedTreeSearch(query)
    })

    function scrollToCurrentMatch(): void {
      const id = currentMatchId.value
      if (id) {
        nextTick(() => {
          vtEl.value?.scrollToItem((it: TreeFlatNode) => it.id === id)
          nextTick(() => markTreeSearchInDOM())
        })
      }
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
    }

    function expandAll(): void {
      expandedMap.clear()
    }

    function collapseAll(): void {
      if (currentData.value === null || currentData.value === undefined) return
      const all = flatten(currentData.value, true)
      for (const n of all) {
        if (n.expandable) expandedMap.set(n.id, false)
      }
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
          await copyText(JSON.stringify(item.value, null, currentIndentStr(state.indent)))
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

    /* 树重渲染后重新标记 */
    watch(flatNodes, () => {
      if (searchInput.value.trim() && matchIds.value.length > 0) {
        nextTick(() => markTreeSearchInDOM())
      }
    })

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
      valueText,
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
      nextMatch,
      prevMatch
    }
  }
})
</script>
