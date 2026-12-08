import { reactive, shallowRef, triggerRef, computed } from 'vue'
import type { HistoryEntry, PathSeg, ParseErrorInfo, ValidState, JSONType } from './types'
import { EXAMPLE_JSON, HISTORY_KEY, RETENTION_KEY, MAX_INPUT_SIZE, MAX_FILE_SIZE, HISTORY_MAX } from './constants'
import { callWorker } from './composables/useJsonWorker'
import { toast, showConfirmModal, showFilenameModal } from './ui'
import { copyText, currentIndentStr, getType, pathToStr, getByPath, setByPath, deleteByPath } from './utils'

export interface AppState {
  inputText: string
  valid: ValidState
  statusMsg: string
  statsText: string
  errorInfo: ParseErrorInfo | null
  formattedText: string
  formattedPlain: boolean
  indent: string
  urlToggle: boolean
  quoteKeys: boolean
  theme: 'dark' | 'light'
  activeTab: string
  formattedSearch: string
  formattedSearchCount: number
  treeSearch: string
  treeSearchCount: number
  wasValid: boolean
  themeBtnLabel: string
  showEditorLineNumbers: boolean
  showFormattedLineNumbers: boolean
  scrollSync: boolean
}

export const state = reactive<AppState>({
  inputText: '',
  valid: 'empty',
  statusMsg: '请输入JSON',
  statsText: '字符: 0',
  errorInfo: null,
  formattedText: '',
  formattedPlain: false,
  indent: '2',
  urlToggle: false,
  quoteKeys: false,
  theme: 'dark',
  activeTab: 'formatted',
  formattedSearch: '',
  formattedSearchCount: 0,
  treeSearch: '',
  treeSearchCount: 0,
  wasValid: false,
  themeBtnLabel: '🌙 主题',
  showEditorLineNumbers: true,
  showFormattedLineNumbers: true,
  scrollSync: false
})

export const currentData = shallowRef<unknown>(null)

export function setStatus(cls: ValidState, msg: string): void {
  state.valid = cls
  state.statusMsg = msg
}

let validateSeq = 0

export async function validateJSON(): Promise<void> {
  const mySeq = ++validateSeq
  const text = state.inputText
  state.statsText = '字符: ' + text.length
  if (!text.trim()) {
    currentData.value = null
    state.errorInfo = null
    setStatus('empty', '请输入JSON')
    state.formattedText = ''
    state.formattedPlain = false
    state.wasValid = false
    return
  }
  if (text.length > MAX_INPUT_SIZE) {
    setStatus('err', '✗ 输入过大 (>5MB)，已停止解析')
    return
  }
  const res = await callWorker<any>('parse', { text, quoteKeysEnabled: state.quoteKeys, indent: state.indent })
  if (mySeq !== validateSeq) return
  if (res.ok) {
    currentData.value = res.data
    state.errorInfo = null
    setStatus('ok', '✓ JSON 合法')
    state.wasValid = true
    const st = res.stats
    state.statsText =
      '字符: ' + text.length + ' | 对象: ' + st.objects + ' | 数组: ' + st.arrays + ' | 数组元素: ' + st.arrayElements + ' | 键值对: ' + st.pairs
    state.formattedText = res.formatted
    state.formattedPlain = false
  } else {
    currentData.value = null
    state.errorInfo = res.error
    setStatus('err', '✗ ' + res.error.message + ' (第 ' + res.error.line + ' 行, 第 ' + res.error.col + ' 列)')
    state.formattedText = ''
    state.formattedPlain = false
    state.wasValid = false
  }
}

export function switchTab(name: string): void {
  state.activeTab = name
}

export function setInputText(text: string): void {
  state.inputText = text
}

/* ---------- 工具栏动作 ---------- */
export async function doFormat(): Promise<void> {
  const res = await callWorker<any>('format', { text: state.inputText, quoteKeysEnabled: state.quoteKeys, indent: state.indent })
  if (res.ok) {
    setInputText(res.formatted)
    await validateJSON()
    switchTab('formatted')
    toast('已格式化')
  } else {
    state.errorInfo = res.error
    setStatus('err', '✗ ' + res.error.message + ' (第 ' + res.error.line + ' 行)')
    switchTab('validation')
  }
}

export async function doCompress(): Promise<void> {
  const res = await callWorker<any>('compress', { text: state.inputText, quoteKeysEnabled: state.quoteKeys, indent: state.indent })
  if (res.ok) {
    setInputText(res.formatted)
    await validateJSON()
    switchTab('formatted')
    toast('已压缩')
  } else {
    state.errorInfo = res.error
    setStatus('err', '✗ ' + res.error.message + ' (第 ' + res.error.line + ' 行)')
    switchTab('validation')
    toast('压缩失败：语法错误')
  }
}


/* ---------- 中文 <-> Unicode 转换 ---------- */
export function doCnToUnicode(): void {
  const text = state.inputText
  if (!text) { toast('请先输入内容'); return }
  const result = text.replace(/[\u4e00-\u9fa5\u3000-\u303f\uff00-\uffef]/g, (char) =>
    '\\u' + char.charCodeAt(0).toString(16).padStart(4, '0')
  )
  setInputText(result)
  validateJSON()
  toast('已转换为 Unicode')
}

export function doUnicodeToCn(): void {
  const text = state.inputText
  if (!text) { toast('请先输入内容'); return }
  const result = text.replace(/\\u([0-9a-fA-F]{4})/g, (_, code) =>
    String.fromCharCode(parseInt(code, 16))
  )
  setInputText(result)
  validateJSON()
  toast('已转换为中文')
}
export function doEscape(): void {
  const r = JSON.stringify(state.inputText)
  state.formattedText = r
  state.formattedPlain = true
  switchTab('formatted')
  toast('已转义')
}

export function doUnescape(): void {
  try {
    const parsed = JSON.parse(state.inputText)
    const r = typeof parsed !== 'string' ? JSON.stringify(parsed, null, currentIndentStr(state.indent)) : parsed
    state.formattedText = r
    state.formattedPlain = true
    switchTab('formatted')
    toast('已去转义')
  } catch (e) {
    toast('去转义失败：需输入合法的 JSON 字符串')
  }
}

export function doExample(): void {
  setInputText(EXAMPLE_JSON)
  validateJSON()
  switchTab('tree')
  toast('已填充示例')
}

export function doClear(): Promise<void> {
  setInputText('')
  return validateJSON()
}

export async function copyResult(): Promise<void> {
  if (!state.inputText.trim()) {
    toast('没有内容可复制')
    return
  }
  if (currentData.value === null || currentData.value === undefined) {
    await copyText(state.inputText)
    toast('已复制')
    return
  }
  await copyText(JSON.stringify(currentData.value, null, currentIndentStr(state.indent)))
  toast('已复制')
}

export async function copyInput(): Promise<void> {
  await copyText(state.inputText)
  toast('已复制')
}

export async function copyFormatted(): Promise<void> {
  await copyText(state.formattedText)
  toast('已复制')
}

export function doDownload(): void {
  if (!state.inputText.trim()) {
    toast('没有内容可下载')
    return
  }
  /* 点击下载 / Ctrl+S 都先弹出文件名弹窗，确认后再真正下载 */
  showFilenameModal('下载文件', 'data.json', (name: string) => {
    let filename = (name || '').trim()
    if (!filename) filename = 'data.json'
    if (!/\.json$/i.test(filename)) filename += '.json'
    let content = state.inputText
    try {
      if (currentData.value !== null && currentData.value !== undefined) {
        content = JSON.stringify(currentData.value, null, currentIndentStr(state.indent))
      }
    } catch (e) { /* ignore */ }
    const blob = new Blob([content], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.click()
    URL.revokeObjectURL(url)
    toast('已下载 ' + filename)
  })
}

export async function handleFileSelect(file: File | null): Promise<void> {
  if (!file) return
  if (file.size > MAX_FILE_SIZE) {
    toast('文件过大 (>10MB)')
    return
  }
  const reader = new FileReader()
  reader.onload = async () => {
    setInputText(String(reader.result || ''))
    await validateJSON()
    if (state.valid === 'ok') {
      switchTab('tree')
      toast('已加载: ' + file.name)
    } else {
      switchTab('validation')
      toast('文件解析失败: ' + file.name)
    }
  }
  reader.readAsText(file)
}

export function toggleTheme(): void {
  const next = state.theme === 'dark' ? 'light' : 'dark'
  state.theme = next
  document.documentElement.setAttribute('data-theme', next)
  state.themeBtnLabel = next === 'dark' ? '🌙 主题' : '☀️ 主题'
}

export function onIndentChange(): void {
  const text = state.inputText
  if (!text.trim() || currentData.value === null || currentData.value === undefined) return
  const mySeq = ++validateSeq
  callWorker<any>('format', { text, quoteKeysEnabled: state.quoteKeys, indent: state.indent }).then((res) => {
    if (mySeq !== validateSeq) return
    if (res.ok) {
      state.formattedText = res.formatted
      state.formattedPlain = false
    }
  })
}

/* ---------- 树编辑同步 ---------- */
export function syncFromTree(): void {
  try {
    setInputText(JSON.stringify(currentData.value, null, currentIndentStr(state.indent)))
    triggerRef(currentData)
    validateJSON()
  } catch (e) {
    toast('同步失败')
  }
}

export function mutateTreeData(mutate: () => void): void {
  try {
    mutate()
    triggerRef(currentData)
    syncFromTree()
  } catch (e) {
    toast('操作失败')
  }
}

/* ---------- 树节点操作 ---------- */
export function treeEditKey(path: PathSeg[], oldKey: string, newKey: string): void {
  mutateTreeData(() => {
    const parentPath = path.slice(0, -1)
    const parent = parentPath.length ? (getByPath(currentData.value, parentPath) as any) : currentData.value
    parent[newKey] = parent[oldKey]
    delete parent[oldKey]
  })
}

export function treeEditValue(path: PathSeg[], rawInput: string): void {
  mutateTreeData(() => {
    let v: unknown = rawInput
    try { v = JSON.parse(rawInput) } catch (e) { /* keep raw string */ }
    setByPath(currentData.value, path, v)
  })
}

export function treeDeleteNode(path: PathSeg[]): void {
  try {
    deleteByPath(currentData.value, path)
    triggerRef(currentData)
    syncFromTree()
  } catch (e) {
    toast('删除失败')
  }
}

export function treeAddChild(path: PathSeg[], type: JSONType): void {
  try {
    const target = path.length ? (getByPath(currentData.value, path) as any) : currentData.value
    if (type === 'object') {
      let nk = 'newKey'
      let i = 1
      while (target[nk] !== undefined) { nk = 'newKey' + i; i++ }
      target[nk] = null
    } else {
      target.push(null)
    }
    triggerRef(currentData)
    syncFromTree()
  } catch (e) {
    toast('添加失败')
  }
}

/* ---------- 历史记录 ---------- */
export const historyState = reactive({
  show: false,
  retention: '86400',
  entries: [] as HistoryEntry[]
})

let lastSavedValue = ''

export function loadHistory(): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY)
    if (!raw) return []
    const arr = JSON.parse(raw) as HistoryEntry[]
    const now = Date.now()
    return arr.filter((e) => e.expire > now)
  } catch (e) {
    return []
  }
}

export function saveHistory(arr: HistoryEntry[]): void {
  try { localStorage.setItem(HISTORY_KEY, JSON.stringify(arr)) } catch (e) { /* ignore */ }
}

export function addHistory(text: string): void {
  const ret = parseInt(historyState.retention, 10)
  if (ret === 0) return
  let arr = loadHistory()
  const now = Date.now()
  arr.unshift({ text, time: now, expire: now + ret * 1000 })
  if (arr.length > HISTORY_MAX) arr = arr.slice(0, HISTORY_MAX)
  saveHistory(arr)
}

export function refreshHistoryList(): void {
  historyState.entries = loadHistory()
}

export function deleteHistoryAt(index: number): void {
  const arr = loadHistory()
  arr.splice(index, 1)
  saveHistory(arr)
  refreshHistoryList()
}

export function clearAllHistory(): void {
  showConfirmModal('清空历史记录', '确定删除全部历史记录？此操作不可撤销。', null, () => {
    saveHistory([])
    refreshHistoryList()
    toast('已清空')
  })
}

export function confirmRestoreHistory(text: string): void {
  showConfirmModal('恢复历史记录', '确定要恢复该历史记录到编辑器吗？当前内容将被覆盖。', text, () => {
    setInputText(text)
    validateJSON()
    toast('已恢复历史记录')
    historyState.show = false
  })
}

export function onRetentionChange(): void {
  try { localStorage.setItem(RETENTION_KEY, historyState.retention) } catch (e) { /* ignore */ }
  if (historyState.retention === '0') {
    saveHistory([])
    refreshHistoryList()
  }
}

export function historySaveCheck(): void {
  const text = state.inputText
  if (!text.trim() || text === lastSavedValue) return
  let toCheck = text
  if (state.quoteKeys) {
    try {
      toCheck = text.replace(/([{,]\s*)([A-Za-z_$][\w$]*)(\s*:)/g, '$1"$2"$3')
    } catch (e) { /* ignore */ }
  }
  try {
    JSON.parse(toCheck)
    addHistory(text)
    lastSavedValue = text
  } catch (e) { /* invalid, skip */ }
}

export function initStore(): void {
  try {
    const savedRet = localStorage.getItem(RETENTION_KEY)
    if (savedRet !== null) historyState.retention = savedRet
  } catch (e) { /* ignore */ }
  try {
    const cleaned = loadHistory()
    saveHistory(cleaned)
  } catch (e) { /* ignore */ }
  refreshHistoryList()
}

/* ---------- 派生 ---------- */
export const rootType = computed<JSONType>(() => getType(currentData.value))
