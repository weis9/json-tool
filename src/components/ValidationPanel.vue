<template>
  <div class="tab-panel" :class="{ active: state.activeTab === 'validation' }" id="panel-validation">
    <div v-if="state.valid === 'empty'" class="empty">请输入 JSON 进行校验</div>
    <div v-else-if="state.valid === 'ok'" class="val-card ok">
      <h3>✓ 校验通过</h3>
      <div class="val-detail">JSON 语法正确，可正常解析。</div>
    </div>
    <div v-else-if="state.errorInfo" class="val-card err">
      <h3>✗ 校验失败</h3>
      <div class="val-error-line">错误行号：第 {{ state.errorInfo.line }} 行，第 {{ state.errorInfo.col }} 列</div>
      <div class="val-detail" style="margin-top:6px;">
        错误信息：{{ state.errorInfo.message }}{{ state.errorInfo.pos >= 0 ? ' (偏移 ' + state.errorInfo.pos + ')' : '' }}
      </div>
      <button class="btn danger" style="margin-top:10px;" @click="copyError">复制错误信息</button>
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent } from 'vue'
import { state } from '../store'
import { copyText } from '../utils'
import { toast } from '../ui'

export default defineComponent({
  name: 'ValidationPanel',
  setup() {
    const copyError = async () => {
      const info = state.errorInfo
      if (!info) return
      await copyText(info.message + ' (第 ' + info.line + ' 行, 第 ' + info.col + ' 列)')
      toast('已复制')
    }
    return { state, copyError }
  }
})
</script>
