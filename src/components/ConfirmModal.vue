<template>
  <div class="modal-overlay" :class="{ show: modalState.show }" @click.self="hideConfirmModal">
    <div class="modal-box">
      <div class="modal-title">{{ modalState.title }}</div>
      <div class="modal-body">{{ modalState.preview ? modalState.preview : modalState.message }}</div>
      <div class="modal-footer">
        <button class="modal-btn cancel" @click="hideConfirmModal">取消</button>
        <button class="modal-btn confirm" @click="onConfirm">确定</button>
      </div>
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent } from 'vue'
import { modalState, hideConfirmModal } from '../ui'

export default defineComponent({
  name: 'ConfirmModal',
  setup() {
    const onConfirm = () => {
      const cb = modalState.onConfirm
      hideConfirmModal()
      if (cb) cb()
    }
    return { modalState, hideConfirmModal, onConfirm }
  }
})
</script>
