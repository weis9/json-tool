<template>
  <div class="tab-panel" :class="{ active: state.activeTab === 'diff' }" id="panel-diff">
    <div class="diff-inputs">
      <textarea id="diffA" v-model="aText" placeholder="JSON A"></textarea>
      <textarea id="diffB" v-model="bText" placeholder="JSON B"></textarea>
    </div>
    <div class="diff-actions">
      <button class="btn primary" id="btnDiff" @click="runDiff">对比差异</button>
      <button class="mini-btn" id="btnDiffLoadAB" @click="loadA">用当前输入填充A</button>
      <button class="mini-btn" id="btnDiffSwap" @click="swapAB">交换A/B</button>
    </div>
    <div id="diffResult">
      <template v-if="viewState === 'empty'">
        <div class="diff-line info">请输入两段 JSON</div>
      </template>
      <template v-else-if="viewState === 'aError'">
        <div class="diff-line del">A 解析失败: {{ aError }}</div>
      </template>
      <template v-else-if="viewState === 'bError'">
        <div class="diff-line del">B 解析失败: {{ bError }}</div>
      </template>
      <template v-else-if="viewState === 'same'">
        <div class="diff-line info">✓ 两个 JSON 完全相同</div>
      </template>
      <template v-else>
        <div class="diff-line info">共 {{ diffCount }} 处差异：</div>
        <div class="diff-cols">
          <div class="diff-col">
            <div
              v-for="(r, i) in leftRows"
              :key="'l' + i"
              class="diff-line"
              :class="typeClass(r.type)"
            >{{ r.text }}</div>
          </div>
          <div class="diff-col">
            <div
              v-for="(r, i) in rightRows"
              :key="'r' + i"
              class="diff-line"
              :class="typeClass(r.type)"
            >{{ r.text }}</div>
          </div>
        </div>
      </template>
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent, ref } from 'vue'
import { state, currentData } from '../store'
import { callWorker } from '../composables/useJsonWorker'
import { currentIndentStr } from '../utils'

interface DiffRow {
  type: 'add' | 'remove' | 'modify' | 'equal'
  text: string
  line?: number
}

export default defineComponent({
  name: 'DiffPanel',
  setup() {
    const aText = ref('')
    const bText = ref('')
    const viewState = ref<'empty' | 'ready' | 'aError' | 'bError' | 'same' | 'diff'>('empty')
    const aError = ref('')
    const bError = ref('')
    const leftRows = ref<DiffRow[]>([])
    const rightRows = ref<DiffRow[]>([])
    const diffCount = ref(0)

    const escapeText = (s: string) => s

    function typeClass(type: string): string {
      if (type === 'add') return 'add'
      if (type === 'remove') return 'del'
      if (type === 'modify') return 'mod'
      return 'same'
    }

    async function runDiff(): Promise<void> {
      if (!aText.value.trim() || !bText.value.trim()) {
        viewState.value = 'empty'
        return
      }
      try {
        const res = await callWorker<any>('diff', { aText: aText.value, bText: bText.value })
        if (!res.ok) {
          if (res.side === 'A') {
            aError.value = res.error.message
            viewState.value = 'aError'
          } else {
            bError.value = res.error.message
            viewState.value = 'bError'
          }
          return
        }
        const rows = res.rows as DiffRow[][]
        leftRows.value = (rows[0] || []) as DiffRow[]
        rightRows.value = (rows[1] || []) as DiffRow[]
        const hasDiff =
          leftRows.value.some((r) => r.type !== 'equal') || rightRows.value.some((r) => r.type !== 'equal')
        if (!hasDiff) {
          viewState.value = 'same'
          return
        }
        const removed = leftRows.value.filter((r) => r.type === 'remove').length
        const added = rightRows.value.filter((r) => r.type === 'add').length
        const modified = leftRows.value.filter((r) => r.type === 'modify').length
        diffCount.value = removed + added + modified
        viewState.value = 'diff'
      } catch (err: any) {
        aError.value = err?.message || String(err)
        viewState.value = 'aError'
      }
    }

    function loadA(): void {
      if (currentData.value !== null && currentData.value !== undefined) {
        aText.value = JSON.stringify(currentData.value, null, currentIndentStr(state.indent))
      } else {
        aText.value = state.inputText
      }
    }

    function swapAB(): void {
      const a = aText.value
      aText.value = bText.value
      bText.value = a
    }

    return {
      state,
      aText,
      bText,
      viewState,
      aError,
      bError,
      leftRows,
      rightRows,
      diffCount,
      escapeText,
      typeClass,
      runDiff,
      loadA,
      swapAB
    }
  }
})
</script>
