/// <reference lib="webworker" />
import { parse as jsonlintParse } from '@prantlf/jsonlint'
import Ajv from 'ajv'
import { JSONPath } from 'jsonpath-plus'
import Differ from 'json-diff-kit/dist/differ'
import type { WorkerRequest, WorkerResponse, Stats, PathSeg, JSONType } from '../types'
import { quoteKeys, computeStats, parseErrorInfo, posToLineCol, locateFromJsonlintReason } from '../utils'

function getType(v: unknown): JSONType {
  if (v === null) return 'null'
  if (Array.isArray(v)) return 'array'
  return typeof v as JSONType
}

function parseText(text: string, quoteKeysEnabled: boolean): { ok: true; data: any } | { ok: false; error: any } {
  let toParse = text
  if (quoteKeysEnabled) {
    try { toParse = quoteKeys(toParse) } catch (e) { /* ignore */ }
  }
  try {
    const data = jsonlintParse(toParse)
    return { ok: true, data }
  } catch (e: any) {
    const reason = typeof e?.reason === 'string' && e.reason ? e.reason : String(e?.message || e)
    const info = parseErrorInfo({ message: reason }, toParse)
    if (info.pos < 0) {
      const pos = locateFromJsonlintReason(reason, toParse)
      if (pos >= 0) {
        const lc = posToLineCol(toParse, pos)
        return { ok: false, error: { message: reason, line: lc.line, col: lc.col, pos } }
      }
    }
    return { ok: false, error: info }
  }
}

function computeStatsOf(data: unknown): Stats {
  return computeStats(data)
}

function generateSchema(value: unknown): any {
  const t = getType(value)
  if (t === 'null') return { type: 'null' }
  if (t === 'array') {
    if ((value as any[]).length === 0) return { type: 'array' }
    return { type: 'array', items: generateSchema((value as any[])[0]) }
  }
  if (t === 'object') {
    const props: Record<string, any> = {}
    const req: string[] = []
    Object.keys(value as object).forEach((k) => { props[k] = generateSchema((value as any)[k]); req.push(k) })
    return { type: 'object', properties: props, required: req }
  }
  if (t === 'number') return Number.isInteger(value) ? { type: 'integer' } : { type: 'number' }
  return { type: t }
}

function pointerToDollarPath(p: string): string {
  if (!p) return '$'
  const segs = p.split('/').slice(1).map((s) => s.replace(/~1/g, '/').replace(/~0/g, '~'))
  let s = '$'
  for (const seg of segs) {
    if (/^[A-Za-z_$][\w$]*$/.test(seg)) s += '.' + seg
    else if (/^(0|[1-9]\d*)$/.test(seg)) s += '[' + seg + ']'
    else s += '[' + JSON.stringify(seg) + ']'
  }
  return s
}

let ajvInstance: Ajv | null = null
function getAjv(): Ajv {
  if (!ajvInstance) {
    ajvInstance = new Ajv({ allErrors: true, strict: false, logger: false })
  }
  return ajvInstance
}

function sortKeysDeep(obj: any): any {
  if (Array.isArray(obj)) return obj.map(sortKeysDeep)
  if (obj && typeof obj === 'object') {
    const r: Record<string, any> = {}
    Object.keys(obj)
      .sort()
      .forEach((k) => { r[k] = sortKeysDeep(obj[k]) })
    return r
  }
  return obj
}

function mergeJSON(a: any, b: any, deep: boolean): any {
  if (!deep) return Object.assign({}, a, b)
  if (getType(a) !== 'object' || getType(b) !== 'object') return b
  const result = Object.assign({}, a)
  Object.keys(b).forEach((k) => {
    if (k in result && getType(result[k]) === 'object' && getType(b[k]) === 'object') result[k] = mergeJSON(result[k], b[k], true)
    else if (k in result && Array.isArray(result[k]) && Array.isArray(b[k])) result[k] = (result[k] as any[]).concat(b[k])
    else result[k] = b[k]
  })
  return result
}

const mockFieldNames = [
  'id', 'name', 'title', 'value', 'type', 'status', 'count', 'price',
  'description', 'active', 'enabled', 'visible', 'code', 'label',
  'url', 'email', 'createdAt', 'updatedAt', 'category', 'tags',
  'data', 'meta', 'info', 'message', 'error', 'result', 'total',
  'page', 'size', 'sort', 'order', 'level', 'priority', 'score'
]

const mockStringSamples = [
  'Hello World', '测试数据', '示例文本', 'admin', 'user@example.com',
  'https://example.com', '2024-01-15', 'pending', 'active', 'completed',
  '产品A', '服务名称', '备注信息', '订单编号', '操作成功'
]

function randomPrimitive(): unknown {
  const r = Math.floor(Math.random() * 5)
  if (r === 0) return mockStringSamples[Math.floor(Math.random() * mockStringSamples.length)]
  if (r === 1) return Math.floor(Math.random() * 10000)
  if (r === 2) return Math.random() < 0.5
  if (r === 3) return null
  return parseFloat((Math.random() * 1000).toFixed(2))
}

function mockJSON(depth: number, arrayLen: number): any {
  if (depth <= 0) return randomPrimitive()
  const r = Math.random()
  if (r < 0.3) return randomPrimitive()
  if (r < 0.7) {
    const n = 1 + Math.floor(Math.random() * 4)
    const obj: Record<string, any> = {}
    const usedNames = new Set<string>()
    for (let i = 0; i < n; i++) {
      let fieldName = mockFieldNames[Math.floor(Math.random() * mockFieldNames.length)]
      /* 避免重复键名 */
      if (usedNames.has(fieldName)) fieldName = fieldName + '_' + i
      usedNames.add(fieldName)
      obj[fieldName] = mockJSON(depth - 1, arrayLen)
    }
    return obj
  }
  const arr: any[] = []
  const len = Math.max(1, arrayLen)
  for (let j = 0; j < len; j++) arr.push(mockJSON(depth - 1, arrayLen))
  return arr
}

function indentStr(indent: string): string {
  if (indent === 'tab') return '\t'
  return new Array(parseInt(indent, 10) + 1).join(' ')
}

function handleMessage(req: WorkerRequest): any {
  switch (req.type) {
    case 'parse': {
      const p = parseText(req.payload.text, req.payload.quoteKeysEnabled)
      if (p.ok) {
        const indent = req.payload.indent !== undefined ? indentStr(req.payload.indent) : '  '
        return { ok: true, data: p.data, stats: computeStatsOf(p.data), formatted: JSON.stringify(p.data, null, indent) }
      }
      return { ok: false, error: p.error }
    }
    case 'format':
    case 'compress': {
      const p = parseText(req.payload.text, req.payload.quoteKeysEnabled)
      if (!p.ok) return { ok: false, error: p.error }
      const indent = req.type === 'compress' ? '' : indentStr(req.payload.indent)
      return { ok: true, formatted: JSON.stringify(p.data, null, indent), data: p.data, stats: computeStatsOf(p.data) }
    }
    case 'diff': {
      const { aText, bText } = req.payload
      let a: any, b: any
      try { a = jsonlintParse(aText) } catch (e: any) {
        return { ok: false, side: 'A', error: parseErrorInfo(e, aText) }
      }
      try { b = jsonlintParse(bText) } catch (e: any) {
        return { ok: false, side: 'B', error: parseErrorInfo(e, bText) }
      }
      const differ = new Differ({})
      const rows = differ.diff(a, b) as unknown as any[][]
      return { ok: true, rows }
    }
    case 'jsonpath': {
      const { data, expr } = req.payload
      const expression = (expr || '').trim()
      if (expression === '$' || expression === '') return { ok: true, results: [data] }
      try {
        const results = JSONPath({ path: expression, json: data, wrap: true })
        return { ok: true, results: results as any[] }
      } catch (e: any) {
        return { ok: false, error: { message: e?.message || String(e) } }
      }
    }
    case 'mock': {
      let depth = parseInt(req.payload.depth, 10) || 3
      let arrayLen = parseInt(req.payload.arrayLen, 10) || 3
      if (depth > 8) depth = 8
      if (arrayLen > 20) arrayLen = 20
      const m = mockJSON(depth, arrayLen)
      return { ok: true, data: m, formatted: JSON.stringify(m, null, indentStr(req.payload.indent)) }
    }
    case 'genSchema': {
      const sch = generateSchema(req.payload.data)
      return { ok: true, schemaText: JSON.stringify(sch, null, 2) }
    }
    case 'validateSchema': {
      const { data, schemaText } = req.payload
      let schema: any
      try {
        schema = jsonlintParse(schemaText)
      } catch (e: any) {
        return { ok: false, stage: 'schema', error: { message: e?.message || String(e) } }
      }
      try {
        const ajv = getAjv()
        const validate = ajv.compile(schema)
        const valid = validate(data)
        if (valid) return { ok: true, valid: true }
        const errors = (validate.errors || []).map((err: any) => ({
          path: pointerToDollarPath(err.instancePath || ''),
          msg: err.message || '校验失败'
        }))
        return { ok: true, valid: false, errors }
      } catch (e: any) {
        return { ok: false, stage: 'schema', error: { message: e?.message || String(e) } }
      }
    }
    case 'sortKeys': {
      const s = sortKeysDeep(req.payload.data)
      return { ok: true, formatted: JSON.stringify(s, null, indentStr(req.payload.indent)) }
    }
    case 'dedupe': {
      const { data, key } = req.payload
      let arr = data
      if (!Array.isArray(arr)) {
        if (arr && Array.isArray((arr as any).items)) arr = (arr as any).items
        else return { ok: false, error: { message: '当前JSON不是数组' } }
      }
      const seen = new Set<unknown>()
      const result: any[] = []
      ;(arr as any[]).forEach((item) => {
        const v = key ? (item && (item as any)[key]) : JSON.stringify(item)
        if (!seen.has(v)) { seen.add(v); result.push(item) }
      })
      return { ok: true, formatted: JSON.stringify(result, null, indentStr(req.payload.indent)), from: (arr as any[]).length, to: result.length }
    }
    case 'merge': {
      const { data, bText, deep, indent } = req.payload
      let b: any
      try {
        b = jsonlintParse(bText)
      } catch (e: any) {
        return { ok: false, error: { message: e?.message || String(e) } }
      }
      const r = mergeJSON(data, b, deep)
      return { ok: true, formatted: JSON.stringify(r, null, indentStr(indent)) }
    }
    default:
      throw new Error('Unknown request type: ' + (req as any).type)
  }
}

self.onmessage = (ev: MessageEvent<WorkerRequest>) => {
  const req = ev.data
  const resp: WorkerResponse = { id: req.id, ok: true }
  try {
    resp.result = handleMessage(req)
  } catch (e: any) {
    resp.ok = false
    resp.error = { message: e?.message || String(e) }
  }
  ; (self as any).postMessage(resp)
}

export {}
