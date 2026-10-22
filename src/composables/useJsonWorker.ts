import type { WorkerRequest, WorkerResponse, WorkerRequestType } from '../types'

let worker: Worker | null = null
let seq = 0
const pending = new Map<number, { resolve: (v: any) => void; reject: (e: any) => void }>()

function ensureWorker(): Worker {
  if (!worker) {
    worker = new Worker(new URL('../workers/json.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (ev: MessageEvent<WorkerResponse>) => {
      const resp = ev.data
      const entry = pending.get(resp.id)
      if (entry) {
        pending.delete(resp.id)
        if (resp.ok) entry.resolve(resp.result)
        else entry.reject(new Error(resp.error?.message || 'Worker 执行失败'))
      }
    }
    worker.onerror = (e) => {
      const err = new Error('Worker 加载失败: ' + (e.message || 'unknown'))
      pending.forEach((entry) => entry.reject(err))
      pending.clear()
    }
  }
  return worker
}

export function callWorker<T = any>(type: WorkerRequestType, payload: any): Promise<T> {
  const w = ensureWorker()
  const id = ++seq
  return new Promise<T>((resolve, reject) => {
    pending.set(id, { resolve, reject })
    const req: WorkerRequest = { id, type, payload }
    w.postMessage(req)
  })
}

export function disposeWorker(): void {
  if (worker) {
    worker.terminate()
    worker = null
    pending.clear()
  }
}
