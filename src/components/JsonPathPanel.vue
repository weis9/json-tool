<template>
  <div class="tab-panel" :class="{ active: state.activeTab === 'jsonpath' }" id="panel-jsonpath">
    <div class="jp-box">
      <input
        type="text"
        id="jsonpathInput"
        placeholder="输入 JSONPath，如 $.author.name 或 $.items[*].id 或 $..url"
        v-model="expr"
        @keydown.enter="runQuery"
      />
      <button class="btn primary" id="btnJsonpath" @click="runQuery">查询</button>
    </div>
    <pre id="jsonpathResult" v-html="resultHtml"></pre>
  </div>
</template>

<script lang="ts">
import { defineComponent, ref } from 'vue'
import { state, currentData } from '../store'
import { callWorker } from '../composables/useJsonWorker'
import { renderHighlightedJSON, currentIndentStr, escapeHtml, linkify } from '../utils'
import { toast } from '../ui'

export default defineComponent({
  name: 'JsonPathPanel',
  setup() {
    const expr = ref('')
    const resultHtml = ref('输入表达式后点击查询')

    /* 格式化单个结果：标量直接显示，对象/数组用 JSON 高亮 */
    function formatResult(val: any): string {
      if (val === null) return '<span class="tok-null">null</span>'
      if (typeof val === 'string') return '<span class="tok-string">' + linkify(val, state.urlToggle) + '</span>'
      if (typeof val === 'number') return '<span class="tok-number">' + escapeHtml(val) + '</span>'
      if (typeof val === 'boolean') return '<span class="tok-boolean">' + val + '</span>'
      /* 对象或数组 */
      const text = JSON.stringify(val, null, currentIndentStr(state.indent))
      return renderHighlightedJSON(text, state.urlToggle, state.quoteKeys)
    }

    async function runQuery(): Promise<void> {
      if (currentData.value === null || currentData.value === undefined) {
        toast('请先输入合法 JSON')
        return
      }
      const e = expr.value.trim()
      if (!e) {
        toast('请输入 JSONPath 表达式')
        return
      }
      try {
        const res = await callWorker<any>('jsonpath', { data: currentData.value, expr: e })
        if (res.ok) {
          const results = res.results
          let html = '<span class="tok-punct">// 共匹配 ' + results.length + ' 项</span>\n'
          if (results.length === 1) {
            html += formatResult(results[0])
          } else if (results.length > 1) {
            for (let i = 0; i < results.length; i++) {
              html += '<span class="tok-punct">// [' + i + ']</span>\n'
              html += formatResult(results[i])
              if (i < results.length - 1) html += '\n'
            }
          }
          resultHtml.value = html
        } else {
          resultHtml.value = '查询出错: ' + (res.error?.message || '未知错误')
        }
      } catch (err: any) {
        resultHtml.value = '查询出错: ' + (err?.message || String(err))
      }
    }

    return { state, expr, resultHtml, runQuery }
  }
})
</script>
