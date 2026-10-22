<template>
  <div
    class="context-menu"
    :class="{ show: ctxState.show }"
    :style="{ left: ctxState.x + 'px', top: ctxState.y + 'px' }"
  >
    <template v-for="(it, i) in ctxState.items" :key="i">
      <div v-if="it.sep" class="ctx-sep"></div>
      <div v-else class="ctx-item" @click="onClick(it)">{{ it.label }}</div>
    </template>
  </div>
</template>

<script lang="ts">
import { defineComponent } from 'vue'
import { ctxState, hideContextMenu, type CtxMenuItem } from '../ui'

export default defineComponent({
  name: 'ContextMenu',
  setup() {
    const onClick = (it: CtxMenuItem) => {
      hideContextMenu()
      if (it.action) it.action()
    }
    return { ctxState, onClick }
  }
})
</script>
