import { reactive } from 'vue'

export const toastState = reactive({
  show: false,
  msg: ''
})

let toastTimer: ReturnType<typeof setTimeout> | null = null

export function toast(msg: string): void {
  toastState.msg = msg
  toastState.show = true
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { toastState.show = false }, 1500)
}

export interface ModalState {
  show: boolean
  title: string
  message: string
  preview: string | null
  onConfirm: (() => void) | null
}

export const modalState = reactive<ModalState>({
  show: false,
  title: '',
  message: '',
  preview: null,
  onConfirm: null
})

export function showConfirmModal(title: string, message: string, preview: string | null, onConfirm: (() => void) | null): void {
  modalState.title = title
  modalState.message = message
  modalState.preview = preview
  modalState.onConfirm = onConfirm
  modalState.show = true
}

export function hideConfirmModal(): void {
  modalState.show = false
  modalState.onConfirm = null
}

export interface FilenameModalState {
  show: boolean
  title: string
  defaultName: string
  onConfirm: ((name: string) => void) | null
}

export const filenameModalState = reactive<FilenameModalState>({
  show: false,
  title: '下载文件',
  defaultName: 'data.json',
  onConfirm: null
})

export function showFilenameModal(title: string, defaultName: string, onConfirm: (name: string) => void): void {
  filenameModalState.title = title
  filenameModalState.defaultName = defaultName
  filenameModalState.onConfirm = onConfirm
  filenameModalState.show = true
}

export function hideFilenameModal(): void {
  filenameModalState.show = false
  filenameModalState.onConfirm = null
}

export interface CtxMenuItem {
  label?: string
  sep?: boolean
  action?: () => void
}

export const ctxState = reactive({
  show: false,
  x: 0,
  y: 0,
  items: [] as CtxMenuItem[]
})

export function showContextMenu(x: number, y: number, items: CtxMenuItem[]): void {
  let px = x
  let py = y
  if (px + 180 > window.innerWidth) px = window.innerWidth - 190
  if (py + 200 > window.innerHeight) py = window.innerHeight - 210
  ctxState.x = px
  ctxState.y = py
  ctxState.items = items
  ctxState.show = true
}

export function hideContextMenu(): void {
  ctxState.show = false
  ctxState.items = []
}
