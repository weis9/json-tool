<template>
  <div class="tab-panel" :class="{ active: state.activeTab === 'formatted' }" id="panel-formatted">
    <div class="formatted-toolbar">
      <input type="text" id="textSearch" placeholder="在格式化文本中搜索..." class="mini-btn" style="padding:5px 8px;" v-model="searchInput" />
      <span id="textSearchCount" style="color:var(--gutter-fg);font-size:12px;">{{ countText }}</span>
      <button class="mini-btn" id="btnCopyFormatted" @click="copyFormatted">复制</button>
    </div>
    <pre id="formattedOutput" ref="outputEl" v-html="renderedHtml"></pre>
  </div>
</template>

<script lang="ts">
import { defineComponent, ref, computed, watch, nextTick } from 'vue'
import { state, copyFormatted } from '../store'
import { escapeHtml, escapeRegex, renderHighlightedJSON } from '../utils'

export default defineComponent({
  name: 'FormattedPanel',
  setup() {
    const searchInput = ref('')
    const outputEl = ref<HTMLElement | null>(null)
    const matchCount = ref(0)

    const renderedHtml = computed(() => {
      if (!state.formattedText) return ''
      if (state.formattedPlain) {
        return escapeHtml(state.formattedText)
      }
      return renderHighlightedJSON(state.formattedText, state.urlToggle, state.quoteKeys)
    })

    const countText = computed(() => (matchCount.value ? '匹配 ' + matchCount.value : ''))

    function markSearchInElement(el: HTMLElement, query: string): number {
      if (!query) return 0
      const re = new RegExp(escapeRegex(query), 'gi')
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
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

    watch([renderedHtml, searchInput], () => {
      const q = searchInput.value.trim()
      nextTick(() => {
        if (outputEl.value) {
          matchCount.value = markSearchInElement(outputEl.value, q)
        }
      })
    })

    return { state, searchInput, outputEl, renderedHtml, countText, copyFormatted }
  }
})
</script>
