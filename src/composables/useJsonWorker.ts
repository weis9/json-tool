import type { WorkerRequest, WorkerResponse, WorkerRequestType } from '../types'

let worker: Worker | null = null
let seq = 0
const pending = new Map<number, { resolve: (v: any) => void; reject: (e: any) => void; timer: ReturnType<typeof setTimeout> }>()

const WORKER_TIMEOUT = 15000 /* 15 秒超时 */

function ensureWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL('../workers/json.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (ev: MessageEvent<WorkerResponse>) => {
      const resp = ev.data
      const entry = pending.get(resp.id)
      if (entry) {
        pending.delete(resp.id)
        clearTimeout(entry.timer)
        if (resp.ok) entry.resolve(resp.result)
        else entry.reject(new Error(resp.error?.message || 'Worker 执行失败'))
      }
    }
    worker.onerror = (e) => {
      const err = new Error('Worker 加载失败: ' + (e.message || 'unknown'))
      pending.forEach((entry) => { clearTimeout(entry.timer); entry.reject(err) })
      pending.clear()
    }
  }
  return worker
}

export function callWorker<T = any>(type: WorkerRequestType, payload: any): Promise<T> {
  const w = ensureWorker()
  const id = ++seq
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id)
      reject(new Error('Worker 执行超时 (' + type + ')'))
    }, WORKER_TIMEOUT)
    pending.set(id, { resolve, reject, timer })
    const req: WorkerRequest = { id, type, payload }
    w.postMessage(req)
  })
}

export function disposeWorker(): void {
  if (worker) {
    worker.terminate()
    worker = null
    pending.forEach((entry) => { clearTimeout(entry.timer); entry.reject(new Error('Worker 已终止')) })
    pending.clear()
  }
}
