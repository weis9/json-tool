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
        @mouseenter="onItemEnter(e.text, $event)"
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
          @mouseleave.stop="onDelLeave(e.text, $event)"
        >✕</span>
      </div>
    </div>
    <div
      v-if="previewVisible"
      ref="tooltipEl"
      class="history-preview-tooltip"
      :style="tooltipStyle"
      @mouseenter="onTooltipEnter"
      @mouseleave="onTooltipLeave"
    >
      <pre>{{ previewContent }}</pre>
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent, ref, nextTick, onMounted, onBeforeUnmount } from 'vue'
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
    const tooltipEl = ref<HTMLElement | null>(null)
    const tooltipStyle = ref<Record<string, string>>({})

    /* 约 120ms 延时关闭：鼠标从列表项移到浮层、或在其间移动时不会立即消失 */
    let closeTimer: ReturnType<typeof setTimeout> | null = null
    /* 当前悬停列表项的位置，用于把浮层贴在它旁边 */
    let anchorRect: DOMRect | null = null

    function clearCloseTimer(): void {
      if (closeTimer) {
        clearTimeout(closeTimer)
        closeTimer = null
      }
    }

    function scheduleClose(): void {
      clearCloseTimer()
      closeTimer = setTimeout(() => { previewVisible.value = false }, 120)
    }

    /* 根据当前项位置与浮层实际尺寸计算坐标：优先右侧，空间不足放左侧，并整体限制在视口内 */
    function positionTooltip(): void {
      const el = tooltipEl.value
      if (!el) return
      const margin = 8
      const gap = 8
      const vw = window.innerWidth
      const vh = window.innerHeight
      const w = el.offsetWidth
      const h = el.offsetHeight
      const base = anchorRect || { right: margin, left: vw / 2, top: margin } as DOMRect

      let left = base.right + gap
      if (left + w > vw - margin) {
        const leftSide = base.left - gap - w
        left = leftSide >= margin ? leftSide : Math.max(margin, vw - margin - w)
      }
      if (left < margin) left = margin

      let top = base.top
      if (top + h > vh - margin) top = vh - margin - h
      if (top < margin) top = margin

      tooltipStyle.value = { left: left + 'px', top: top + 'px' }
    }

    function openPreview(text: string, rect: DOMRect | null): void {
      clearCloseTimer()
      if (rect) anchorRect = rect
      previewContent.value = text
      previewVisible.value = true
      nextTick(positionTooltip)
    }

    function itemRect(target: EventTarget | null): DOMRect | null {
      const row = (target as HTMLElement | null)?.closest('.history-item') as HTMLElement | null
      return row ? row.getBoundingClientRect() : null
    }

    function onItemEnter(text: string, e: MouseEvent): void {
      openPreview(text, (e.currentTarget as HTMLElement).getBoundingClientRect())
    }

    function onItemLeave(): void {
      scheduleClose()
    }

    function onTooltipEnter(): void {
      clearCloseTimer()
    }

    function onTooltipLeave(): void {
      scheduleClose()
    }

    function onDelEnter(): void {
      clearCloseTimer()
      previewVisible.value = false
    }

    function onDelLeave(text: string, e: MouseEvent): void {
      openPreview(text, itemRect(e.currentTarget))
    }

    /* 视口变化或面板滚动时，若浮层可见则重新定位，保证始终在窗口内 */
    function onViewportChange(): void {
      if (previewVisible.value) nextTick(positionTooltip)
    }

    onMounted(() => {
      window.addEventListener('resize', onViewportChange)
      window.addEventListener('scroll', onViewportChange, true)
    })

    onBeforeUnmount(() => {
      clearCloseTimer()
      window.removeEventListener('resize', onViewportChange)
      window.removeEventListener('scroll', onViewportChange, true)
    })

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
      tooltipEl,
      tooltipStyle,
      onItemEnter,
      onItemLeave,
      onTooltipEnter,
      onTooltipLeave,
      onDelEnter,
      onDelLeave
    }
  }
})
</script>
