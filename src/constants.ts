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
  longString:
    '这是一个很长的字符串，用于测试自动换行功能是否正常工作。它包含了很多字符，应该会超出面板宽度从而触发换行。重复一遍：这是一个很长的字符串，用于测试自动换行功能是否正常工作。',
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

export const EXAMPLE_JSON = JSON.stringify(EXAMPLE_OBJ, null, 2)

export const HISTORY_KEY = 'json-tool-history'
export const RETENTION_KEY = 'json-tool-retention'

export const MAX_INPUT_SIZE = 5 * 1024 * 1024
export const MAX_FILE_SIZE = 10 * 1024 * 1024
export const HISTORY_MAX = 50
