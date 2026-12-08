<template>
  <div class="modal-overlay" :class="{ show: filenameModalState.show }" @click.self="cancel">
    <div class="modal-box">
      <div class="modal-title">{{ filenameModalState.title }}</div>
      <div class="modal-input-wrap">
        <input
          ref="inputEl"
          class="modal-input"
          type="text"
          v-model="filename"
          placeholder="请输入文件名，如 data.json"
          @keydown.enter.prevent="onConfirm"
          @keydown.esc.prevent="cancel"
        />
      </div>
      <div class="modal-footer">
        <button class="modal-btn cancel" @click="cancel">取消</button>
        <button class="modal-btn confirm" @click="onConfirm">确认</button>
      </div>
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent, ref, watch, nextTick } from 'vue'
import { filenameModalState, hideFilenameModal } from '../ui'

export default defineComponent({
  name: 'FilenameModal',
  setup() {
    const filename = ref('')
    const inputEl = ref<HTMLInputElement | null>(null)

    /* 弹窗打开时回填默认文件名并自动聚焦、全选 */
    watch(
      () => filenameModalState.show,
      (show) => {
        if (!show) return
        filename.value = filenameModalState.defaultName
        nextTick(() => {
          inputEl.value?.focus()
          inputEl.value?.select()
        })
      }
    )

    const onConfirm = () => {
      const cb = filenameModalState.onConfirm
      const name = filename.value
      hideFilenameModal()
      if (cb) cb(name)
    }

    const cancel = () => {
      hideFilenameModal()
    }

    return { filenameModalState, filename, inputEl, onConfirm, cancel }
  }
})
</script>
