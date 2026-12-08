<template>
  <header class="toolbar">
    <span class="brand">JSON 工具</span>
        <div class="btn-group">
      <button class="btn" id="btnExample" @click="doExample">示例</button>
      <button class="btn" id="btnClear" @click="onClear">清空</button>
      <button class="btn primary" id="btnValidate" @click="onValidate">解析</button>
      <button class="btn" id="btnUpload" @click="onUpload">上传</button>
      <button class="btn" id="btnDownload" @click="doDownload">下载</button>
      <button class="btn" id="btnFormat" @click="doFormat">格式化</button>
      <button class="btn" id="btnCompress" @click="doCompress">压缩</button>
      <button class="btn" id="btnCnToUnicode" @click="doCnToUnicode">中文转Unicode</button>
      <button class="btn" id="btnUnicodeToCn" @click="doUnicodeToCn">Unicode转中文</button>
      <button class="btn" id="btnEscape" @click="doEscape">转义</button>
      <button class="btn" id="btnUnescape" @click="doUnescape">去转义</button>
      <input type="file" id="fileInput" ref="fileInputEl" accept=".json,application/json,.txt" style="display:none" @change="onFileChange" />
      <button class="btn" id="btnTheme" @click="toggleTheme">{{ state.themeBtnLabel }}</button>
    </div>
    <div class="ctrl-group">
      <label>缩进
        <select id="indentSelect" v-model="state.indent" @change="onIndentChange">
          <option value="2">2 空格</option>
          <option value="4">4 空格</option>
          <option value="tab">Tab</option>
        </select>
      </label>
      <label class="switch">树形视图滑动同步<input type="checkbox" v-model="state.scrollSync" /><span class="slider"></span></label>
      <label class="switch">URL可点击跳转<input type="checkbox" id="urlToggle" v-model="state.urlToggle" @change="onUrlToggle" /><span class="slider"></span></label>
      <label class="switch">给key加引号<input type="checkbox" id="quoteKeysToggle" v-model="state.quoteKeys" @change="onQuoteKeysToggle" /><span class="slider"></span></label>
    </div>
  </header>

  <div class="mobile-pane-switch" role="tablist" aria-label="输入输出切换">
    <button type="button" class="mp-btn" :class="{ active: mobilePane === 'input' }" @click="switchMobilePane('input')">输入</button>
    <button type="button" class="mp-btn" :class="{ active: mobilePane === 'output' }" @click="switchMobilePane('output')">输出</button>
  </div>

  <main class="split" :class="'mobile-pane-' + mobilePane">
    <section class="pane input-pane" ref="inputPaneEl">
      <div class="pane-head">
        <button class="mini-btn" id="btnHistory" ref="btnHistoryEl" @click="toggleHistory">📜 历史</button>
        <select id="historyRetention" v-model="historyState.retention" title="历史保留时间" style="font-size:12px;" @change="onRetentionChange">
          <option value="0">不记录</option>
          <option value="3600">1小时</option>
          <option value="86400">24小时</option>
          <option value="604800">7天</option>
          <option value="2592000">30天</option>
        </select>
        <span style="margin-left:8px;">输入编辑器</span>
        <span class="spacer"></span>
        <button class="mini-btn" id="btnCopyInput" @click="copyInput">复制输入</button>
        <label class="switch" style="font-size:12px;">行号<input type="checkbox" v-model="state.showEditorLineNumbers" /><span class="slider"></span></label>
      </div>
      <HistoryPanel ref="historyPanelEl" />
      <JsonEditor
        ref="editorEl"
        v-model="state.inputText"
        :error-info="state.errorInfo"
        :indent="state.indent"
        :theme="state.theme"
        :show-line-numbers="state.showEditorLineNumbers"
        @paste="onEditorPaste"
      />
    </section>

    <div class="divider" ref="dividerEl" :class="{ dragging: dragging }" @mousedown.prevent="onDividerDown">
      <div class="divider-grip"></div>
    </div>

    <section class="pane output-pane" ref="outputPaneEl">
      <div class="tabs">
        <button
          v-for="tb in tabs"
          :key="tb.name"
          class="tab"
          :class="{ active: state.activeTab === tb.name }"
          @click="switchTab(tb.name)"
        >{{ tb.label }}</button>
      </div>
      <div class="tab-panels">
        <FormattedPanel />
        <TreePanel />
        <ValidationPanel />
        <JsonPathPanel />
        <DiffPanel />
        <ToolboxPanel />
        <HelpPanel />
      </div>
    </section>
  </main>

  <footer class="statusbar">
    <span id="statusValid" :class="state.valid">{{ state.statusMsg }}</span>
    <span class="spacer"></span>
    <span id="statusStats">{{ state.statsText }}</span>
  </footer>

  <ContextMenu />
  <ToastMsg />
  <ConfirmModal />
  <FilenameModal />
</template>

<script lang="ts">
import { defineComponent, ref, onMounted, onBeforeUnmount, watch } from 'vue'
import JsonEditor from './components/JsonEditor.vue'
import HistoryPanel from './components/HistoryPanel.vue'
import FormattedPanel from './components/FormattedPanel.vue'
import TreePanel from './components/TreePanel.vue'
import ValidationPanel from './components/ValidationPanel.vue'
import JsonPathPanel from './components/JsonPathPanel.vue'
import DiffPanel from './components/DiffPanel.vue'
import ToolboxPanel from './components/ToolboxPanel.vue'
import HelpPanel from './components/HelpPanel.vue'
import ContextMenu from './components/ContextMenu.vue'
import ToastMsg from './components/ToastMsg.vue'
import ConfirmModal from './components/ConfirmModal.vue'
import FilenameModal from './components/FilenameModal.vue'
import {
  state,
  historyState,
  validateJSON,
  switchTab,
  doFormat,
  doCompress,
  doCnToUnicode,
  doUnicodeToCn,
  doEscape,
  doUnescape,
  doExample,
  doClear,
  copyInput,
  doDownload,
  handleFileSelect,
  toggleTheme,
  onIndentChange,
  initStore,
  historySaveCheck,
  refreshHistoryList,
  onRetentionChange
} from './store'
import { hideContextMenu, toast, modalState, filenameModalState } from './ui'
import { disposeWorker } from './composables/useJsonWorker'
import { useScrollSync } from './composables/useScrollSync'
import { debounce } from './utils'

export default defineComponent({
  name: 'App',
  components: {
    JsonEditor,
    HistoryPanel,
    FormattedPanel,
    TreePanel,
    ValidationPanel,
    JsonPathPanel,
    DiffPanel,
    ToolboxPanel,
    HelpPanel,
    ContextMenu,
    ToastMsg,
    ConfirmModal,
    FilenameModal
  },
  setup() {
    useScrollSync()
    const tabs = [
      { name: 'formatted', label: '格式化文本' },
      { name: 'tree', label: '树形视图' },
      { name: 'validation', label: '校验信息' },
      { name: 'jsonpath', label: 'JSONPath' },
      { name: 'diff', label: 'Diff对比' },
      { name: 'toolbox', label: '工具箱' },
      { name: 'help', label: '使用说明' }
    ]

    const fileInputEl = ref<HTMLInputElement | null>(null)
    const inputPaneEl = ref<HTMLElement | null>(null)
    const outputPaneEl = ref<HTMLElement | null>(null)
    const dividerEl = ref<HTMLElement | null>(null)
    const btnHistoryEl = ref<HTMLElement | null>(null)
    const historyPanelEl = ref<InstanceType<typeof HistoryPanel> | null>(null)
    const editorEl = ref<InstanceType<typeof JsonEditor> | null>(null)
    const dragging = ref(false)

    /* ---------- 移动端单面板切换 ---------- */
    const mobilePane = ref<'input' | 'output'>('input')
    const switchMobilePane = (pane: 'input' | 'output'): void => {
      mobilePane.value = pane
    }
    watch(mobilePane, (pane) => {
      if (pane === 'input') {
        requestAnimationFrame(() => editorEl.value?.requestMeasure())
      }
    })

    /* ---------- 编辑器输入联动（防抖校验 + 防抖存历史） ---------- */
    /* 编辑器修改时：校验失败跳校验页，成功不跳转（保持当前页） */
    const debouncedValidate = debounce(async () => {
      await validateJSON()
      if (state.valid === 'err') {
        switchTab('validation')
      }
    }, 300)
    const debouncedHistory = debounce(historySaveCheck, 1000)

    const onValidate = async () => {
      /* 取消可能挂起的防抖校验，避免 seq 竞争导致 state.valid 未更新 */
      debouncedValidate.cancel()
      await validateJSON()
      if (state.valid === 'ok') {
        switchTab('tree')
        toast('解析成功')
      } else if (state.valid === 'err') {
        switchTab('validation')
      }
    }

    const onEditorPaste = async () => {
      /* 粘贴后校验，成功跳树形图，失败跳校验信息 */
      await validateJSON()
      if (state.valid === 'ok') {
        switchTab('tree')
      } else if (state.valid === 'err') {
        switchTab('validation')
      }
    }

    const onClear = async () => {
      await doClear()
      editorEl.value?.focus()
    }

    const onUpload = () => {
      fileInputEl.value?.click()
    }

    const onFileChange = (e: Event) => {
      const target = e.target as HTMLInputElement
      handleFileSelect(target.files && target.files[0] ? target.files[0] : null)
      target.value = ''
    }

    const onUrlToggle = () => { /* 响应式自动重渲染格式化文本与树 */ }
    const onQuoteKeysToggle = () => {
      validateJSON()
    }

    const toggleHistory = () => {
      historyState.show = !historyState.show
      refreshHistoryList()
    }

    watch(
      () => state.inputText,
      () => {
        debouncedValidate()
        debouncedHistory()
      }
    )

    /* ---------- 分隔条拖拽 ---------- */
    let onDocMouseMove: ((e: MouseEvent) => void) | null = null
    let onDocMouseUp: (() => void) | null = null

    function onDividerDown(): void {
      dragging.value = true
      document.body.style.cursor = 'col-resize'
      onDocMouseMove = (e: MouseEvent) => {
        if (!dragging.value || !inputPaneEl.value || !outputPaneEl.value) return
        const splitEl = document.querySelector('.split') as HTMLElement | null
        if (!splitEl) return
        const rect = splitEl.getBoundingClientRect()
        let x = e.clientX - rect.left
        const w = rect.width
        const minW = 200
        if (x < minW) x = minW
        if (x > w - minW) x = w - minW
        const pct = (x / w) * 100
        inputPaneEl.value.style.flex = '0 0 ' + pct + '%'
        outputPaneEl.value.style.flex = '1 1 ' + (100 - pct) + '%'
        editorEl.value?.requestMeasure()
      }
      onDocMouseUp = () => {
        if (dragging.value) {
          dragging.value = false
          document.body.style.cursor = ''
          editorEl.value?.requestMeasure()
        }
      }
      document.addEventListener('mousemove', onDocMouseMove)
      document.addEventListener('mouseup', onDocMouseUp)
    }

    /* ---------- 全局点击：隐藏右键菜单 / 关闭历史面板 ---------- */
    const onDocClick = (e: MouseEvent) => {
      hideContextMenu()
      if (historyState.show) {
        const target = e.target as Node
        const panelHost = historyPanelEl.value?.$el as Node | null
        const btn = btnHistoryEl.value
        if (panelHost && !panelHost.contains(target) && btn && !btn.contains(target)) {
          historyState.show = false
        }
      }
    }

    const onDocContextMenu = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null
      if (!target || !target.closest('.tree-row')) {
        hideContextMenu()
      }
    }

    /* ---------- 键盘快捷键 ---------- */
    const onDocKeyDown = (e: KeyboardEvent) => {
      /* 弹窗打开时交由弹窗自身处理回车/Esc，避免全局快捷键误触发 */
      if (modalState.show || filenameModalState.show) return
      const mod = e.ctrlKey || e.metaKey
      if (!mod) return
      const key = e.key.toLowerCase()
      if (key === 'enter') {
        e.preventDefault()
        onValidate()
      } else if (key === 's') {
        e.preventDefault()
        doDownload()
      } else if (key === 'f' && e.shiftKey) {
        e.preventDefault()
        doFormat()
      } else if (key === 'i') {
        e.preventDefault()
        doCompress()
      } else if (key === 'k') {
        e.preventDefault()
        onClear()
      }
    }

    /* ---------- 拖拽上传文件 ---------- */
    const onDocDragOver = (e: DragEvent) => {
      if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
        e.preventDefault()
        e.dataTransfer.dropEffect = 'copy'
      }
    }
    const onDocDrop = (e: DragEvent) => {
      if (!e.dataTransfer || !e.dataTransfer.files || e.dataTransfer.files.length === 0) return
      e.preventDefault()
      handleFileSelect(e.dataTransfer.files[0])
    }

    onMounted(() => {
      document.addEventListener('click', onDocClick)
      document.addEventListener('contextmenu', onDocContextMenu)
      document.addEventListener('keydown', onDocKeyDown)
      document.addEventListener('dragover', onDocDragOver)
      document.addEventListener('drop', onDocDrop)
      initStore()
    })

    onBeforeUnmount(() => {
      disposeWorker()
      document.removeEventListener('click', onDocClick)
      document.removeEventListener('contextmenu', onDocContextMenu)
      document.removeEventListener('keydown', onDocKeyDown)
      document.removeEventListener('dragover', onDocDragOver)
      document.removeEventListener('drop', onDocDrop)
      if (onDocMouseMove) document.removeEventListener('mousemove', onDocMouseMove)
      if (onDocMouseUp) document.removeEventListener('mouseup', onDocMouseUp)
    })

    return {
      state,
      historyState,
      tabs,
      fileInputEl,
      inputPaneEl,
      outputPaneEl,
      dividerEl,
      btnHistoryEl,
      historyPanelEl,
      editorEl,
      dragging,
      mobilePane,
      switchMobilePane,
      onValidate,
      onEditorPaste,
      doFormat,
      doCompress,
      doCnToUnicode,
      doUnicodeToCn,
      doEscape,
      doUnescape,
      doExample,
      onClear,
      copyInput,
      doDownload,
      onUpload,
      onFileChange,
      toggleTheme,
      onIndentChange,
      onUrlToggle,
      onQuoteKeysToggle,
      toggleHistory,
      onRetentionChange,
      onDividerDown,
      switchTab
    }
  }
})
</script>
