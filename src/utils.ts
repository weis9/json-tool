import type { JSONType, ParseErrorInfo, PathSeg } from './types'

export function escapeHtml(s: unknown): string {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function getType(v: unknown): JSONType {
  if (v === null) return 'null'
  if (Array.isArray(v)) return 'array'
  return typeof v as JSONType
}

const URL_RE = /https?:\/\/[^\s"'<>\]\)}]+/gi

export function linkify(text: string, enabled: boolean, decoratePlain?: (seg: string) => string): string {
  /* decoratePlain：对纯文本段做附加装饰（如搜索 mark），先装饰再转义由调用方保证安全 */
  const dec = decoratePlain || ((seg: string) => escapeHtml(seg))
  if (!enabled) return dec(text)
  let result = ''
  let last = 0
  let m: RegExpExecArray | null
  URL_RE.lastIndex = 0
  while ((m = URL_RE.exec(text)) !== null) {
    const full = m[0]
    const url = full.replace(/[.,;:!?)\]\}]+$/, '')
    const tail = full.slice(url.length)
    result += dec(text.slice(last, m.index))
    result +=
      '<a href="' + escapeHtml(url) + '" target="_blank" rel="noopener" class="url-link" title="' + escapeHtml(url) + '">' + dec(url) + '</a>'
    result += dec(tail)
    last = m.index + full.length
  }
  result += dec(text.slice(last))
  return result
}

/* 在纯文本段中标记搜索关键词：基于原始文本位置分割后逐段转义，不破坏已生成的 HTML 标签 */
export function markSegmentHtml(segment: string, query: string, isCurrent: boolean): string {
  const escaped = escapeHtml(segment)
  if (!query) return escaped
  const re = new RegExp(escapeRegex(query), 'gi')
  const cls = isCurrent ? ' class="current"' : ''
  let out = ''
  let last = 0
  let m: RegExpExecArray | null
  re.lastIndex = 0
  while ((m = re.exec(segment)) !== null) {
    if (m.index > last) out += escapeHtml(segment.slice(last, m.index))
    out += '<mark' + cls + '>' + escapeHtml(m[0]) + '</mark>'
    last = m.index + m[0].length
    if (m[0].length === 0) re.lastIndex++
  }
  if (last < segment.length) out += escapeHtml(segment.slice(last))
  return out || escaped
}

export function renderHighlightedJSON(text: string, linkUrls: boolean, quoteKeys = true): string {
  let html = ''
  let i = 0
  const n = text.length
  while (i < n) {
    const c = text[i]
    if (c === '"') {
      let j = i + 1
      while (j < n) {
        if (text[j] === '\\') { j += 2; continue }
        if (text[j] === '"') { j++; break }
        j++
      }
      const str = text.slice(i, j)
      let k = j
      while (k < n && /\s/.test(text[k])) k++
      const isKey = text[k] === ':'
      if (isKey) {
        const keyDisplay = quoteKeys ? str : str.charAt(0) === '"' ? str.slice(1, -1) : str
        html += '<span class="tok-key">' + escapeHtml(keyDisplay) + '</span>'
      } else {
        const inner = str.slice(1, -1)
        html += '<span class="tok-string">"' + linkify(inner, linkUrls) + '"</span>'
      }
      i = j
    } else if (c === '-' || (c >= '0' && c <= '9')) {
      let j = i
      if (text[j] === '-') j++
      while (j < n && /[0-9.eE+\-]/.test(text[j])) j++
      html += '<span class="tok-number">' + escapeHtml(text.slice(i, j)) + '</span>'
      i = j
    } else if (text.substring(i, i + 4) === 'true') { html += '<span class="tok-boolean">true</span>'; i += 4 } else if (text.substring(i, i + 5) === 'false') { html += '<span class="tok-boolean">false</span>'; i += 5 } else if (text.substring(i, i + 4) === 'null') { html += '<span class="tok-null">null</span>'; i += 4 } else { html += escapeHtml(c); i++ }
  }
  return html
}

export function quoteKeys(text: string): string {
  return text.replace(/([{,]\s*)([A-Za-z_$][\w$]*)(\s*:)/g, '$1"$2"$3')
}

export function pathToStr(path: PathSeg[]): string {
  let s = '$'
  for (let i = 0; i < path.length; i++) {
    const p = path[i]
    if (typeof p === 'number') s += '[' + p + ']'
    else if (/^[A-Za-z_$][\w$]*$/.test(p)) s += '.' + p
    else s += "['" + p + "']"
  }
  return s
}

export function getByPath(obj: any, path: PathSeg[]): unknown {
  let cur = obj
  for (let i = 0; i < path.length; i++) cur = cur[path[i] as any]
  return cur
}

export function setByPath(obj: any, path: PathSeg[], value: unknown): void {
  let cur = obj
  for (let i = 0; i < path.length - 1; i++) cur = cur[path[i] as any]
  cur[path[path.length - 1] as any] = value
}

export function deleteByPath(obj: any, path: PathSeg[]): void {
  let cur = obj
  for (let i = 0; i < path.length - 1; i++) cur = cur[path[i] as any]
  delete cur[path[path.length - 1] as any]
}

export function parseErrorInfo(e: { message?: string; location?: { offset?: number; line?: number; column?: number } }, text: string): ParseErrorInfo {
  let pos = -1
  let line = -1
  let col = -1
  let m: RegExpExecArray | null
  const message = e.message || String(e)
  const loc = (e as any).location
  if (loc && typeof loc.offset === 'number' && loc.offset >= 0) {
    pos = loc.offset
    if (typeof loc.line === 'number' && loc.line > 0) line = loc.line
    if (typeof loc.column === 'number' && loc.column > 0) col = loc.column
  }
  if (pos < 0) {
    m = /at position (\d+)/.exec(message)
    if (m) pos = parseInt(m[1], 10)
  }
  if (pos < 0) {
    m = /at line (\d+) column (\d+)/.exec(message)
    if (m) { line = parseInt(m[1], 10); col = parseInt(m[2], 10) }
  }
  if (pos >= 0 && line < 0) {
    line = 1
    col = 1
    const limit = Math.min(pos, text.length)
    for (let i = 0; i < limit; i++) {
      if (text[i] === '\n') { line++; col = 1 } else col++
    }
  }
  if (line < 0) line = 1
  if (col < 0) col = 1
  return { message, line, col, pos }
}

export function posToLineCol(text: string, pos: number): { line: number; col: number } {
  let line = 1
  let col = 1
  const limit = Math.min(pos, text.length)
  for (let i = 0; i < limit; i++) {
    if (text[i] === '\n') { line++; col = 1 } else col++
  }
  return { line, col }
}

export function locateFromJsonlintReason(reason: string, text: string): number {
  const tm = /Unexpected token '((?:[^'\\]|\\.)*)'/.exec(reason)
  const token = tm ? tm[1] : null
  if (!token) return -1
  let ctx: string | null = null
  let fromStart = false
  let m = /\.\.\."([\s\S]*)"\.\.\. is not valid JSON$/.exec(reason)
  if (m) ctx = m[1]
  else if ((m = /\.\.\."([\s\S]*)" is not valid JSON$/.exec(reason))) ctx = m[1]
  else if ((m = /^Unexpected token '(?:[^'\\]|\\.)*', "([\s\S]*)" is not valid JSON$/.exec(reason))) {
    ctx = m[1]
    fromStart = true
  }
  if (!ctx) return -1
  let base = -1
  if (fromStart) {
    const probe = ctx.slice(0, Math.min(ctx.length, 16))
    if (text.startsWith(probe)) base = 0
  } else {
    base = text.indexOf(ctx)
  }
  if (base < 0) {
    const normText = text.replace(/\r?\n/g, ' ')
    const normCtx = ctx.replace(/\r?\n/g, ' ')
    const ni = normText.indexOf(normCtx)
    if (ni >= 0) {
      let count = 0
      let oi = 0
      for (; oi < text.length && count < ni; oi++) count++
      base = oi
    }
  }
  if (base < 0) return -1
  const inner = ctx.indexOf(token)
  if (inner < 0) return -1
  return base + inner
}

export function computeStats(obj: unknown): { objects: number; arrays: number; pairs: number; arrayElements: number } {
  let objects = 0
  let arrays = 0
  let pairs = 0
  let arrayElements = 0
  /* 迭代式遍历，避免深层嵌套 JSON 栈溢出 */
  const stack: unknown[] = [obj]
  while (stack.length) {
    const v = stack.pop()
    if (v === null) continue
    if (Array.isArray(v)) {
      arrays++
      arrayElements += v.length
      for (let i = 0; i < v.length; i++) stack.push(v[i])
    } else if (typeof v === 'object') {
      objects++
      const keys = Object.keys(v as object)
      pairs += keys.length
      for (let i = 0; i < keys.length; i++) stack.push((v as any)[keys[i]])
    }
  }
  return { objects, arrays, pairs, arrayElements }
}

export function currentIndentStr(indent: string): string {
  if (indent === 'tab') return '\t'
  return new Array(parseInt(indent, 10) + 1).join(' ')
}

export function copyText(text: string): Promise<void> {
  return new Promise((resolve) => {
    const fallbackCopy = () => {
      const ta = document.createElement('textarea')
      ta.value = text
      document.body.appendChild(ta)
      ta.select()
      try { document.execCommand('copy') } catch (e) { /* ignore */ }
      document.body.removeChild(ta)
      resolve()
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => resolve()).catch(fallbackCopy)
    } else {
      fallbackCopy()
    }
  })
}

export function debounce<T extends (...args: any[]) => void>(fn: T, ms: number): ((...args: Parameters<T>) => void) & { cancel: () => void } {
  let timer: ReturnType<typeof setTimeout> | null = null
  const wrapped = ((...args: Parameters<T>) => {
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => { timer = null; fn(...args) }, ms)
  }) as any
  wrapped.cancel = () => { if (timer) clearTimeout(timer); timer = null }
  return wrapped
}
