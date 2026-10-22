<template>
  <div class="toast" :class="{ show: toastState.show }">{{ toastState.msg }}</div>
</template>

<script lang="ts">
import { defineComponent } from 'vue'
import { toastState } from '../ui'

export default defineComponent({
  name: 'ToastMsg',
  setup() {
    return { toastState }
  }
})
</script>
