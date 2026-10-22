export type JSONType = 'null' | 'array' | 'string' | 'number' | 'boolean' | 'object'

export interface ParseErrorInfo {
  message: string
  line: number
  col: number
  pos: number
}

export interface Stats {
  objects: number
  arrays: number
  pairs: number
  arrayElements: number
}

export type PathSeg = string | number

export type ValidState = 'empty' | 'ok' | 'err'

export interface TreeFlatNode {
  id: string
  path: PathSeg[]
  key: string | null
  value: unknown
  type: JSONType
  depth: number
  expandable: boolean
  expanded: boolean
  hasChildren: boolean
  childCount: number
  displayText: string
}

export interface HistoryEntry {
  text: string
  time: number
  expire: number
}

export interface DiffRowView {
  type: 'added' | 'removed' | 'modified' | 'same'
  text: string
  line: number
}

export interface AjvErrorView {
  path: string
  msg: string
}

export type WorkerRequestType =
  | 'parse'
  | 'format'
  | 'compress'
  | 'diff'
  | 'jsonpath'
  | 'mock'
  | 'genSchema'
  | 'validateSchema'
  | 'sortKeys'
  | 'dedupe'
  | 'merge'

export interface WorkerRequest {
  id: number
  type: WorkerRequestType
  payload: any
}

export interface WorkerResponse {
  id: number
  ok: boolean
  result?: any
  error?: any
}
