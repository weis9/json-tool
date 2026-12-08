<template>
  <div class="tab-panel" :class="{ active: state.activeTab === 'formatted' }" id="panel-formatted">
    <div class="formatted-toolbar">
      <input type="text" id="textSearch" placeholder="在格式化文本中搜索..." class="mini-btn" style="padding:5px 8px;" v-model="searchInput" />
      <span id="textSearchCount" style="color:var(--gutter-fg);font-size:12px;">{{ countText }}</span>
      <button class="mini-btn" id="btnPrevMatch" @click="prevMatch" :disabled="matchCount === 0">↑</button>
      <button class="mini-btn" id="btnNextMatch" @click="nextMatch" :disabled="matchCount === 0">↓</button>
      <button class="mini-btn" id="btnCopyFormatted" @click="copyFormatted">复制</button>
      <label class="switch" style="font-size:12px;margin-left:auto;">行号<input type="checkbox" v-model="state.showFormattedLineNumbers" /><span class="slider"></span></label>
    </div>
    <pre id="formattedOutput" ref="outputEl" v-html="renderedHtml"></pre>
  </div>
</template>

<script lang="ts">
import { defineComponent, ref, computed, watch, nextTick } from 'vue'
import { state, copyFormatted } from '../store'
import { escapeHtml, escapeRegex, renderHighlightedJSON, debounce } from '../utils'

export default defineComponent({
  name: 'FormattedPanel',
  setup() {
    const searchInput = ref('')
    const outputEl = ref<HTMLElement | null>(null)
    const matchCount = ref(0)
    const currentMatchIndex = ref(0)
    let matchElements: HTMLElement[] = []

    const baseHtml = computed(() => {
      if (!state.formattedText) return ''
      if (state.formattedPlain) {
        return escapeHtml(state.formattedText)
      }
      return renderHighlightedJSON(state.formattedText, state.urlToggle, state.quoteKeys)
    })

    const renderedHtml = computed(() => {
      const html = baseHtml.value
      if (!html) return ''
      if (state.showFormattedLineNumbers) {
        const lines = html.split('\n')
        /* 用空字符串 join——display:block 已换行，加 \n 会产生额外空行 */
        return lines.map((line, i) =>
          '<span class="fmt-line"><span class="fmt-line-num">' + (i + 1) + '</span>' + line + '</span>'
        ).join('')
      }
      return html
    })

    const countText = computed(() => {
      if (!matchCount.value) return ''
      return (currentMatchIndex.value + 1) + '/' + matchCount.value
    })

    function markSearchInElement(el: HTMLElement, query: string): number {
      if (!query) return 0
      const re = new RegExp(escapeRegex(query), 'gi')
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode(node) { const p = node.parentElement; return (p && p.classList.contains("fmt-line-num")) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT } })
      const nodes: Text[] = []
      while (walker.nextNode()) nodes.push(walker.currentNode as Text)
      let count = 0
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
          frag.appendChild(mark)
          last = m.index + m[0].length
          count++
        }
        if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)))
        tn.parentNode?.replaceChild(frag, tn)
      })
      return count
    }

    function collectMarks(): void {
      matchElements = []
      if (!outputEl.value) return
      const marks = outputEl.value.querySelectorAll('mark')
      marks.forEach((m) => matchElements.push(m as HTMLElement))
    }

    function highlightCurrent(): void {
      matchElements.forEach((m, i) => {
        m.classList.toggle('current', i === currentMatchIndex.value)
      })
      const cur = matchElements[currentMatchIndex.value]
      if (cur) {
        cur.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
      }
    }

    function nextMatch(): void {
      if (matchElements.length === 0) return
      currentMatchIndex.value = (currentMatchIndex.value + 1) % matchElements.length
      highlightCurrent()
    }

    function prevMatch(): void {
      if (matchElements.length === 0) return
      currentMatchIndex.value = (currentMatchIndex.value - 1 + matchElements.length) % matchElements.length
      highlightCurrent()
    }

    function doSearch(): void {
      const q = searchInput.value.trim()
      nextTick(() => {
        if (outputEl.value) {
          /* 先重置 innerHTML 清除上次搜索的 <mark> 标记，再重新标记 */
          outputEl.value.innerHTML = renderedHtml.value
          matchCount.value = q ? markSearchInElement(outputEl.value, q) : 0
          if (matchCount.value > 0) {
            collectMarks()
            currentMatchIndex.value = 0
            highlightCurrent()
          } else {
            matchElements = []
          }
        }
      })
    }
    /* renderedHtml 变化时立即搜索（内容更新），searchInput 变化时防抖 */
    watch(renderedHtml, () => doSearch())
    const debouncedSearch = debounce(doSearch, 200)
    watch(searchInput, () => debouncedSearch())

    return { state, searchInput, outputEl, renderedHtml, countText, matchCount, prevMatch, nextMatch, copyFormatted }
  }
})
</script>
