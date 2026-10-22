<template>
  <div class="tab-panel" :class="{ active: state.activeTab === 'toolbox' }" id="panel-toolbox">
    <div class="tool-section">
      <h3>JSON Schema 生成与校验</h3>
      <div class="tool-row">
        <button class="btn" id="btnGenSchema" @click="genSchema">根据当前JSON生成Schema</button>
        <button class="btn" id="btnValidateSchema" @click="validateSchema">用下方Schema校验当前JSON</button>
      </div>
      <div class="tool-row">
        <textarea id="schemaText" v-model="schemaText" placeholder='生成的/待校验的 JSON Schema，例如 {"type":"object","properties":{...}}'></textarea>
      </div>
      <div class="tool-output" id="schemaOutput" v-html="schemaOutputHtml"></div>
    </div>
    <div class="tool-section">
      <h3>对象按键名排序</h3>
      <div class="tool-row">
        <button class="btn" id="btnSortKeys" @click="sortKeys">对当前JSON按键名排序</button>
        <span style="color:var(--gutter-fg);font-size:12px;">结果会回填到编辑器</span>
      </div>
    </div>
    <div class="tool-section">
      <h3>数组对象按指定key去重</h3>
      <div class="tool-row">
        <input type="text" id="dedupeKey" v-model="dedupeKey" placeholder="去重依据的key，如 id" />
        <button class="btn" id="btnDedupe" @click="dedupe">去重</button>
        <span style="color:var(--gutter-fg);font-size:12px;">对当前JSON顶层数组（或对象内名为items的数组）去重</span>
      </div>
    </div>
    <div class="tool-section">
      <h3>JSON 合并</h3>
      <div class="tool-row">
        <span style="font-size:12px;">合并目标B（与当前输入A合并）：</span>
      </div>
      <div class="tool-row">
        <textarea id="mergeB" v-model="mergeB" placeholder="合并目标 JSON B"></textarea>
      </div>
      <div class="tool-row">
        <button class="btn" id="btnShallowMerge" @click="shallowMerge">浅合并</button>
        <button class="btn" id="btnDeepMerge" @click="deepMerge">深合并</button>
      </div>
    </div>
    <div class="tool-section">
      <h3>Mock 随机生成 JSON</h3>
      <div class="tool-row">
        <label>深度 <input type="number" id="mockDepth" v-model.number="mockDepth" min="1" max="8" /></label>
        <label>数组长度 <input type="number" id="mockArrayLen" v-model.number="mockArrayLen" min="0" max="20" /></label>
        <button class="btn" id="btnMock" @click="mock">生成</button>
        <span style="color:var(--gutter-fg);font-size:12px;">结果回填到编辑器</span>
      </div>
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent, ref } from 'vue'
import { state, currentData, setInputText, validateJSON, switchTab } from '../store'
import { callWorker } from '../composables/useJsonWorker'
import { renderHighlightedJSON, escapeHtml } from '../utils'
import { toast } from '../ui'

export default defineComponent({
  name: 'ToolboxPanel',
  setup() {
    const schemaText = ref('')
    const schemaOutputHtml = ref('Schema 操作结果将显示在此')
    const dedupeKey = ref('')
    const mergeB = ref('')
    const mockDepth = ref(3)
    const mockArrayLen = ref(3)

    function needData(msg: string): boolean {
      if (currentData.value === null || currentData.value === undefined) {
        toast(msg)
        return false
      }
      return true
    }

    async function genSchema(): Promise<void> {
      if (!needData('请先输入合法 JSON')) return
      try {
        const res = await callWorker<any>('genSchema', { data: currentData.value })
        schemaText.value = res.schemaText
        schemaOutputHtml.value = renderHighlightedJSON(res.schemaText, false)
        toast('已生成 Schema')
      } catch (e: any) {
        schemaOutputHtml.value = escapeHtml('生成失败: ' + (e?.message || String(e)))
      }
    }

    async function validateSchema(): Promise<void> {
      if (!needData('请先输入合法 JSON')) return
      const txt = schemaText.value.trim()
      if (!txt) {
        toast('请输入 Schema')
        return
      }
      try {
        const res = await callWorker<any>('validateSchema', { data: currentData.value, schemaText: txt })
        if (!res.ok) {
          schemaOutputHtml.value = escapeHtml('Schema 解析失败: ' + res.error.message)
          return
        }
        if (res.valid) {
          schemaOutputHtml.value = '<span class="tok-boolean">✓ 校验通过，数据符合 Schema</span>'
        } else {
          const lines = res.errors.map((e: any) => escapeHtml(e.path + ': ' + e.msg)).join('\n')
          schemaOutputHtml.value = '<span class="tok-null">共 ' + res.errors.length + ' 处不符：</span>\n' + lines
        }
      } catch (e: any) {
        schemaOutputHtml.value = escapeHtml('Schema 解析失败: ' + (e?.message || String(e)))
      }
    }

    async function sortKeys(): Promise<void> {
      if (!needData('请先输入合法 JSON')) return
      try {
        const res = await callWorker<any>('sortKeys', { data: currentData.value, indent: state.indent })
        setInputText(res.formatted)
        await validateJSON()
        toast('已按键名排序')
      } catch (e: any) {
        toast('排序失败')
      }
    }

    async function dedupe(): Promise<void> {
      if (!needData('请先输入合法 JSON')) return
      const key = dedupeKey.value.trim()
      try {
        const res = await callWorker<any>('dedupe', { data: currentData.value, key, indent: state.indent })
        if (!res.ok) {
          toast(res.error?.message || '去重失败')
          return
        }
        setInputText(res.formatted)
        await validateJSON()
        toast('去重完成：' + res.from + ' → ' + res.to)
      } catch (e: any) {
        toast('去重失败: ' + (e?.message || String(e)))
      }
    }

    async function doMerge(deep: boolean): Promise<void> {
      if (!needData('请先输入合法 JSON (作为A)')) return
      const bt = mergeB.value.trim()
      if (!bt) {
        toast('请输入合并目标B')
        return
      }
      try {
        const res = await callWorker<any>('merge', { data: currentData.value, bText: bt, deep, indent: state.indent })
        if (!res.ok) {
          toast('合并失败: ' + res.error.message)
          return
        }
        setInputText(res.formatted)
        await validateJSON()
        toast((deep ? '深' : '浅') + '合并完成')
      } catch (e: any) {
        toast('合并失败: ' + (e?.message || String(e)))
      }
    }

    const shallowMerge = () => doMerge(false)
    const deepMergeFn = () => doMerge(true)

    async function mock(): Promise<void> {
      try {
        const res = await callWorker<any>('mock', {
          depth: mockDepth.value,
          arrayLen: mockArrayLen.value,
          indent: state.indent
        })
        setInputText(res.formatted)
        await validateJSON()
        switchTab('tree')
        toast('已生成随机 JSON')
      } catch (e: any) {
        toast('生成失败: ' + (e?.message || String(e)))
      }
    }

    return {
      state,
      schemaText,
      schemaOutputHtml,
      dedupeKey,
      mergeB,
      mockDepth,
      mockArrayLen,
      genSchema,
      validateSchema,
      sortKeys,
      dedupe,
      shallowMerge,
      deepMerge: deepMergeFn,
      mock
    }
  }
})
</script>
