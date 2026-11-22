<template>
  <div ref="containerEl" class="vt-container" @scroll.passive="onScroll">
    <div class="vt-space" :style="{ height: totalHeight + 'px' }"></div>
    <div v-for="v in visibleList" :key="v.item.id" class="vt-row" :style="{ top: v.top + 'px' }">
      <slot :item="v.item"></slot>
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent, ref, computed, onMounted, onBeforeUnmount, watch, PropType } from 'vue'

export default defineComponent({
  name: 'VirtualTree',
  props: {
    items: { type: Array as PropType<any[]>, required: true },
    estimateHeight: { type: Function as PropType<(item: any, contentWidth: number) => number>, required: true },
    buffer: { type: Number, default: 8 }
  },
  setup(props) {
    const containerEl = ref<HTMLElement | null>(null)
    const scrollTop = ref(0)
    const viewH = ref(400)
    const contentW = ref(600)

    const heights = computed<number[]>(() => {
      const w = Math.max(contentW.value - 100, 60)
      return props.items.map((it) => props.estimateHeight(it, w))
    })

    const tops = computed<number[]>(() => {
      const t: number[] = []
      let acc = 0
      for (const h of heights.value) {
        t.push(acc)
        acc += h
      }
      return t
    })

    const totalHeight = computed(() => {
      const hs = heights.value
      const ts = tops.value
      if (!hs.length) return 0
      return ts[ts.length - 1] + hs[hs.length - 1]
    })

    function findStart(target: number): number {
      const t = tops.value
      let lo = 0
      let hi = t.length - 1
      let ans = 0
      while (lo <= hi) {
        const mid = (lo + hi) >> 1
        if (t[mid] <= target) { ans = mid; lo = mid + 1 } else { hi = mid - 1 }
      }
      return ans
    }

    const visibleList = computed(() => {
      const t = tops.value
      if (!t.length) return []
      const st = Math.max(0, scrollTop.value)
      const vh = Math.max(viewH.value, 100)
      const startIdx = Math.max(0, findStart(st) - props.buffer)
      const endIdx = Math.min(t.length - 1, findStart(st + vh) + props.buffer)
      const out: Array<{ item: any; top: number }> = []
      for (let i = startIdx; i <= endIdx; i++) {
        out.push({ item: props.items[i], top: t[i] })
      }
      return out
    })

    let raf = 0
    function onScroll(): void {
      if (raf) return
      raf = requestAnimationFrame(() => {
        raf = 0
        if (containerEl.value) {
          scrollTop.value = containerEl.value.scrollTop
        }
      })
    }

    let ro: ResizeObserver | null = null
    onMounted(() => {
      if (containerEl.value) {
        viewH.value = containerEl.value.clientHeight || 400
        contentW.value = containerEl.value.clientWidth || 600
        ro = new ResizeObserver(() => {
          if (containerEl.value) {
            viewH.value = containerEl.value.clientHeight || 400
            contentW.value = containerEl.value.clientWidth || 600
          }
        })
        ro.observe(containerEl.value)
      }
    })

    onBeforeUnmount(() => {
      if (ro) ro.disconnect()
      if (raf) cancelAnimationFrame(raf)
    })

    watch(
      () => props.items,
      () => {
        if (containerEl.value) {
          const maxScroll = totalHeight.value - containerEl.value.clientHeight
          if (containerEl.value.scrollTop > maxScroll) {
            containerEl.value.scrollTop = Math.max(0, maxScroll)
            scrollTop.value = containerEl.value.scrollTop
          }
        }
      }
    )

    function scrollToTop(): void {
      if (containerEl.value) {
        containerEl.value.scrollTop = 0
        scrollTop.value = 0
      }
    }

    function scrollToItem(predicate: (item: any) => boolean, smooth = true): boolean {
      const idx = props.items.findIndex(predicate)
      if (idx < 0) return false
      if (!containerEl.value) return true
      const el = containerEl.value
      const top = tops.value[idx]
      const h = heights.value[idx] || 0
      const st = el.scrollTop
      const vh = el.clientHeight
      /* block:'nearest' 语义：目标行已完全在可视区内则不滚动 */
      if (top >= st && top + h <= st + vh) return true
      /* 在上方滚到顶对齐，在下方滚到底对齐 */
      const target = Math.max(0, top < st ? top : top + h - vh)
      if (smooth) {
        /* 平滑滚动：scrollTop 由 scroll 事件经 rAF 驱动逐帧更新，虚拟列表逐帧渲染，行内容不中断 */
        el.scrollTo({ top: target, behavior: 'smooth' })
      } else {
        el.scrollTop = target
        scrollTop.value = el.scrollTop
      }
      return true
    }

    return { containerEl, totalHeight, visibleList, onScroll, scrollToTop, scrollToItem }
  }
})
</script>

<style scoped>
.vt-container {
  position: relative;
  overflow: auto;
  overflow-x: hidden;
  height: 100%;
  min-height: 0;
}
.vt-space {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  pointer-events: none;
}
.vt-row {
  position: absolute;
  left: 0;
  right: 0;
  contain: content;
}
</style>
