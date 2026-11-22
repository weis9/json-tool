<template>
  <div class="history-panel" :class="{ show: historyState.show }">
    <div class="history-head">
      <span>历史记录</span>
      <span class="spacer"></span>
      <button class="mini-btn" id="btnRefreshHistory" @click="onRefresh">刷新列表</button>
      <button class="mini-btn" id="btnClearHistory" @click="clearAllHistory">全部删除</button>
      <button class="mini-btn" id="btnCloseHistory" @click="closePanel">✕</button>
    </div>
    <div class="history-list" id="historyList">
      <div v-if="historyState.entries.length === 0" class="empty">暂无历史记录</div>
      <div
        v-for="(e, idx) in historyState.entries"
        :key="e.time + '-' + idx"
        class="history-item"
        @click="confirmRestoreHistory(e.text)"
        @mouseenter="onItemEnter(e.text)"
        @mouseleave="onItemLeave"
      >
        <span class="h-index">{{ idx + 1 }}</span>
        <span class="h-time">{{ formatTime(e.time) }}</span>
        <span class="h-preview">{{ preview(e.text) }}</span>
        <span
          class="h-del"
          title="删除此条"
          @click.stop="deleteHistoryAt(idx)"
          @mouseenter.stop="onDelEnter"
          @mouseleave.stop="onDelLeave(e.text)"
        >✕</span>
      </div>
    </div>
    <div
      v-if="previewVisible"
      class="history-preview-tooltip"
    >
      <pre>{{ previewContent }}</pre>
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent, ref } from 'vue'
import { historyState, refreshHistoryList, deleteHistoryAt, clearAllHistory, confirmRestoreHistory } from '../store'
import { toast } from '../ui'

export default defineComponent({
  name: 'HistoryPanel',
  setup() {
    const formatTime = (time: number) => new Date(time).toLocaleString('zh-CN', { hour12: false })
    const preview = (text: string) => text.replace(/\n/g, ' ').slice(0, 60)
    const closePanel = () => { historyState.show = false }
    const onRefresh = () => {
      refreshHistoryList()
      toast('已刷新')
    }

    const previewVisible = ref(false)
    const previewContent = ref('')

    function onItemEnter(text: string): void {
      previewContent.value = text
      previewVisible.value = true
    }

    function onItemLeave(): void {
      previewVisible.value = false
    }

    function onDelEnter(): void {
      previewVisible.value = false
    }

    function onDelLeave(text: string): void {
      previewContent.value = text
      previewVisible.value = true
    }

    return {
      historyState,
      formatTime,
      preview,
      deleteHistoryAt,
      clearAllHistory,
      confirmRestoreHistory,
      closePanel,
      onRefresh,
      previewVisible,
      previewContent,
      onItemEnter,
      onItemLeave,
      onDelEnter,
      onDelLeave
    }
  }
})
</script>
