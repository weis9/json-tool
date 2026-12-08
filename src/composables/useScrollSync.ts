import { onMounted, onBeforeUnmount } from 'vue'
import { state } from '../store'

/* 树形视图滑动同步：输入编辑器(CodeMirror) ↔ 树形视图 两者按滚动比例同步纵向滚动。
   要点：
   1) document 捕获阶段监听 scroll（scroll 不冒泡，但捕获阶段可拿到），滚动时动态查询真实容器，
      避免树形视图懒渲染/热更新把旧 DOM 引用缓存下来导致失效；
   2) 用 drivenAt(WeakMap) 记录“程序化设置 scrollTop 的时间”，对刚被程序化驱动的容器在其后
      一小段时间内到达的 scroll 事件直接忽略（回声），从根本上避免“A 滚→驱动 B→B 回声又回写 A”
      的互相回写；否则会打断树形视图搜索的平滑跳转、也会让同步抖动；
   3) 仅同步当前可见、可滚动的容器（隐藏标签页 clientHeight 为 0，自动跳过）。 */
export function useScrollSync() {
  const drivenAt = new WeakMap<HTMLElement, number>()
  const DRIVEN_SUPPRESS_MS = 160

  function editorScroller(): HTMLElement | null {
    const v = (window as any).__jsonEditorView
    return v && v.scrollDOM ? (v.scrollDOM as HTMLElement) : null
  }
  function treeScroller(): HTMLElement | null {
    return document.querySelector('#treeView') as HTMLElement | null
  }
  function scrollers(): HTMLElement[] {
    const list: HTMLElement[] = []
    const e = editorScroller(); if (e) list.push(e)
    const t = treeScroller(); if (t) list.push(t)
    return list
  }
  function driveTo(el: HTMLElement, top: number): void {
    if (Math.abs(el.scrollTop - top) <= 1) return
    drivenAt.set(el, performance.now())
    el.scrollTop = top
  }

  function onAnyScroll(e: Event): void {
    const src = e.target as HTMLElement | null
    if (!src) return
    // 刚被程序化驱动过的容器，其 scroll 是回声，忽略，避免互相回写/打断平滑滚动
    if (performance.now() - (drivenAt.get(src) || 0) < DRIVEN_SUPPRESS_MS) return
    if (!state.scrollSync) return
    const all = scrollers()
    if (all.indexOf(src) === -1) return
    if (src.clientHeight === 0) return
    const srcMax = src.scrollHeight - src.clientHeight
    if (srcMax <= 0) return
    const ratio = src.scrollTop / srcMax
    for (const el of all) {
      if (el === src) continue
      if (el.clientHeight === 0) continue
      const max = el.scrollHeight - el.clientHeight
      if (max <= 0) continue
      driveTo(el, Math.round(ratio * max))
    }
  }

  onMounted(() => {
    document.addEventListener('scroll', onAnyScroll, { capture: true, passive: true })
  })
  onBeforeUnmount(() => {
    document.removeEventListener('scroll', onAnyScroll, true)
  })
}
