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
import { renderHighlightedJSON, currentIndentStr } from '../utils'
import { toast } from '../ui'

export default defineComponent({
  name: 'JsonPathPanel',
  setup() {
    const expr = ref('')
    const resultHtml = ref('输入表达式后点击查询')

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
          const text = JSON.stringify(res.results, null, currentIndentStr(state.indent))
          resultHtml.value =
            '<span class="tok-punct">// 共匹配 ' + res.results.length + ' 项</span>\n' +
            renderHighlightedJSON(text, state.urlToggle, state.quoteKeys)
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
