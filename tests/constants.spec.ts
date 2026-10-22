import { describe, it, expect } from 'vitest'

const EXAMPLE_OBJ = {
  name: 'JSON解析工具',
  version: '2.0.1',
  active: true,
  deprecated: false,
  count: 0,
  negative: -42,
  float: 3.14159,
  bigNumber: 9007199254740991,
  scientific: 1.23e-7,
  emptyObject: {},
  emptyArray: [],
  nullValue: null,
  longString: '这是一个很长的字符串，用于测试自动换行功能是否正常工作。它包含了很多字符，应该会超出面板宽度从而触发换行。重复一遍：这是一个很长的字符串，用于测试自动换行功能是否正常工作。',
  unicode: '中文测试 \u2713 \u2717 \u2192 \u2190 \u2191 \u2193 \u00A9 \u2122',
  escapedChars: 'Tab\tNewline\nQuote"Backslash\\Slash/',
  url: 'https://example.com/path?query=value&foo=bar',
  nested: { level1: { level2: { level3: { level4: '深层嵌套值' } } } },
  tags: ['json', 'parser', 'validator', 123, true, null],
  items: [
    { id: 1, label: '第一项', price: 9.9, url: 'http://item1.com' },
    { id: 2, label: '第二项', price: 19.99, url: 'https://item2.com' },
    { id: 3, label: '第三项', price: -5.5, url: 'https://item3.com' }
  ],
  matrix: [[1, 2, 3], [4, 5, 6], [7, 8, 9]],
  numericKeys: { '0': 'zero', '1': 'one', 100: 'hundred' },
  mixed: {
    arr: [1, 'two', true, null, { obj: 'in array' }, [1, 2]],
    bool: true,
    negFloat: -0.001,
    emptyStr: ''
  },
  author: { name: '开发者', email: 'dev@example.com', url: 'https://example.com', verified: true },
  meta: null
}

describe('常量模块', () => {
  it('EXAMPLE_JSON 与原版结构一致', async () => {
    const mod = await import('../src/constants')
    const parsed = JSON.parse(mod.EXAMPLE_JSON)
    expect(Object.keys(parsed).length).toBe(Object.keys(EXAMPLE_OBJ).length)
    expect(parsed.name).toBe('JSON解析工具')
    expect(parsed.negative).toBe(-42)
    expect(parsed.scientific).toBe(1.23e-7)
    expect(parsed.items.length).toBe(3)
    expect(parsed.items[1].price).toBe(19.99)
    expect(parsed.matrix).toEqual([[1, 2, 3], [4, 5, 6], [7, 8, 9]])
    expect(parsed.unicode).toContain('\u2713')
    expect(parsed.escapedChars).toBe('Tab\tNewline\nQuote"Backslash\\Slash/')
    expect(parsed.nullValue).toBeNull()
    expect(JSON.stringify(parsed)).toBe(JSON.stringify(EXAMPLE_OBJ))
  })
  it('localStorage 键名与原版一致', async () => {
    const mod = await import('../src/constants')
    expect(mod.HISTORY_KEY).toBe('json-tool-history')
    expect(mod.RETENTION_KEY).toBe('json-tool-retention')
  })
})
