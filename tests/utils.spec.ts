import { describe, it, expect } from 'vitest'
import {
  escapeHtml,
  escapeRegex,
  getType,
  linkify,
  renderHighlightedJSON,
  quoteKeys,
  pathToStr,
  getByPath,
  setByPath,
  deleteByPath,
  parseErrorInfo,
  computeStats,
  currentIndentStr,
  posToLineCol,
  locateFromJsonlintReason,
  markSegmentHtml
} from '../src/utils'

describe('escapeHtml', () => {
  it('转义特殊字符', () => {
    expect(escapeHtml('<b>')).toBe('&lt;b&gt;')
    expect(escapeHtml('a&b')).toBe('a&amp;b')
    expect(escapeHtml('a"b')).toBe('a&quot;b')
  })
})

describe('escapeRegex', () => {
  it('转义正则元字符', () => {
    expect(escapeRegex('a.b*c')).toBe('a\\.b\\*c')
    expect(new RegExp(escapeRegex('1+1=2')).test('1+1=2')).toBe(true)
    expect(new RegExp(escapeRegex('1+1=2')).test('111=2')).toBe(false)
  })
})

describe('getType', () => {
  it('识别类型', () => {
    expect(getType(null)).toBe('null')
    expect(getType([1, 2])).toBe('array')
    expect(getType('x')).toBe('string')
    expect(getType(1)).toBe('number')
    expect(getType(true)).toBe('boolean')
    expect(getType({})).toBe('object')
  })
})

describe('linkify', () => {
  it('未启用时纯转义', () => {
    expect(linkify('https://a.com', false)).toBe('https://a.com')
  })
  it('启用时生成链接', () => {
    expect(linkify('see https://a.com now', true)).toBe(
      'see <a href="https://a.com" target="_blank" rel="noopener" class="url-link" title="https://a.com">https://a.com</a> now'
    )
  })
  it('尾部标点剥离', () => {
    const html = linkify('go to https://a.com/x.', true)
    expect(html).toContain('href="https://a.com/x"')
    expect(html.endsWith('.</a>') || /\.<\/a>/.test(html)).toBe(false)
  })
  it('decoratePlain 对非 URL 文本段和 URL 显示文本生效，标签结构不被破坏', () => {
    const dec = (seg: string) => (seg ? '[' + seg + ']' : seg)
    expect(linkify('a https://b.com c', true, dec)).toBe(
      '[a ]<a href="https://b.com" target="_blank" rel="noopener" class="url-link" title="https://b.com">[https://b.com]</a>[ c]'
    )
  })
})

describe('markSegmentHtml', () => {
  it('空查询时仅转义', () => {
    expect(markSegmentHtml('<a> & "b"', '', false)).toBe('&lt;a&gt; &amp; &quot;b&quot;')
  })
  it('无匹配时返回转义文本', () => {
    expect(markSegmentHtml('hello world', 'xyz', false)).toBe('hello world')
  })
  it('标记匹配内容并转义', () => {
    expect(markSegmentHtml('foo & bar', 'bar', false)).toBe('foo &amp; <mark>bar</mark>')
  })
  it('当前匹配加 current 类', () => {
    expect(markSegmentHtml('abab', 'ab', true)).toBe('<mark class="current">ab</mark><mark class="current">ab</mark>')
  })
  it('大小写不敏感且保留原文', () => {
    expect(markSegmentHtml('Foo FOO', 'foo', false)).toBe('<mark>Foo</mark> <mark>FOO</mark>')
  })
  it('查询词含正则特殊字符时按字面匹配', () => {
    expect(markSegmentHtml('a.b c', 'a.b', false)).toBe('<mark>a.b</mark> c')
  })
  it('多段分割时上下文文本完整保留', () => {
    expect(markSegmentHtml('xfooy', 'foo', false)).toBe('x<mark>foo</mark>y')
  })
})

describe('renderHighlightedJSON', () => {
  it('键名高亮', () => {
    const html = renderHighlightedJSON('{"a":1}', false, true)
    expect(html).toContain('<span class="tok-key">&quot;a&quot;</span>')
    expect(html).toContain('<span class="tok-number">1</span>')
  })
  it('quoteKeys=false 去掉键引号', () => {
    const html = renderHighlightedJSON('{"a":1}', false, false)
    expect(html).toContain('<span class="tok-key">a</span>')
  })
  it('布尔/null 高亮', () => {
    const html = renderHighlightedJSON('[true, false, null]', false)
    expect(html).toContain('<span class="tok-boolean">true</span>')
    expect(html).toContain('<span class="tok-boolean">false</span>')
    expect(html).toContain('<span class="tok-null">null</span>')
  })
  it('负数与科学计数法', () => {
    const html = renderHighlightedJSON('-42 1.2e-7', false)
    expect(html).toContain('<span class="tok-number">-42</span>')
    expect(html).toContain('<span class="tok-number">1.2e-7</span>')
  })
})

describe('quoteKeys', () => {
  it('给无引号键加引号', () => {
    expect(quoteKeys('{a: 1, b: 2}')).toBe('{"a": 1, "b": 2}')
  })
  it('已有引号不受影响', () => {
    expect(quoteKeys('{"a": 1}')).toBe('{"a": 1}')
  })
})

describe('pathToStr', () => {
  it('合法标识符用点号', () => {
    expect(pathToStr(['a', 'b'])).toBe('$.a.b')
  })
  it('数字索引用方括号', () => {
    expect(pathToStr(['items', 0])).toBe('$.items[0]')
  })
  it('特殊字符键用引号', () => {
    expect(pathToStr(['a-b'])).toBe("$['a-b']")
  })
  it('空路径为根', () => {
    expect(pathToStr([])).toBe('$')
  })
})

describe('get/set/deleteByPath', () => {
  const obj = { a: { b: [1, 2, { c: 3 }] } }
  it('getByPath', () => {
    expect(getByPath(obj, ['a', 'b', 2, 'c'])).toBe(3)
  })
  it('setByPath', () => {
    const o = { a: { b: 1 } }
    setByPath(o, ['a', 'b'], 9)
    expect(o.a.b).toBe(9)
  })
  it('deleteByPath', () => {
    const o = { a: { b: 1, c: 2 } }
    deleteByPath(o, ['a', 'b'])
    expect('b' in o.a).toBe(false)
    expect(o.a.c).toBe(2)
  })
})

describe('parseErrorInfo', () => {
  it('从 location 提取行列', () => {
    const info = parseErrorInfo({ message: 'Unexpected token', location: { offset: 5, line: 2, column: 3 } }, '{}\n   x')
    expect(info.line).toBe(2)
    expect(info.col).toBe(3)
    expect(info.pos).toBe(5)
  })
  it('从 message position 计算', () => {
    const text = '{\n"a": 1,\n}'
    const info = parseErrorInfo({ message: 'Unexpected token } in JSON at position 12' }, text)
    expect(info.pos).toBe(12)
    expect(info.line).toBe(3)
  })
  it('缺省时行列为1', () => {
    const info = parseErrorInfo({ message: 'bad' }, '')
    expect(info.line).toBe(1)
    expect(info.col).toBe(1)
  })
})

describe('computeStats', () => {
  it('统计对象/数组/键值对/数组元素', () => {
    const st = computeStats({ a: 1, b: [1, 2], c: { d: null } })
    expect(st.objects).toBe(2)
    expect(st.arrays).toBe(1)
    expect(st.pairs).toBe(4)
    expect(st.arrayElements).toBe(2)
  })
  it('顶层数组（与原版一致：内层数组元素也计入）', () => {
    const st = computeStats([1, [2]])
    expect(st.arrays).toBe(2)
    expect(st.arrayElements).toBe(3)
    expect(st.objects).toBe(0)
  })
})

describe('currentIndentStr', () => {
  it('2/4/tab', () => {
    expect(currentIndentStr('2')).toBe('  ')
    expect(currentIndentStr('4')).toBe('    ')
    expect(currentIndentStr('tab')).toBe('\t')
  })
})

describe('locateFromJsonlintReason（无position错误的上下文定位）', () => {
  const userInput = [
    '[',
    '  [',
    '    1,',
    '    2,',
    '    3',
    '  ],',
    '  [',
    '    4,',
    '    5,',
    '    6',
    '  ],，',
    '  [',
    '    7,',
    '    8,',
    '    9',
    '  ]',
    ']'
  ].join('\n')

  it('全角逗号定位到第11行第5列', () => {
    const reason = "Unexpected token '，', ...\"    6\n  ],，\n  [\n    \"... is not valid JSON"
    const pos = locateFromJsonlintReason(reason, userInput)
    expect(pos).toBe(59)
    const lc = posToLineCol(userInput, pos)
    expect(lc.line).toBe(11)
    expect(lc.col).toBe(5)
  })
  it('短输入 {"a":} 定位到第1行第6列', () => {
    const reason = "Unexpected token '}', \"{\"a\":}\" is not valid JSON"
    const pos = locateFromJsonlintReason(reason, '{"a":}')
    expect(pos).toBe(5)
    const lc = posToLineCol('{"a":}', pos)
    expect(lc.line).toBe(1)
    expect(lc.col).toBe(6)
  })
  it('尾部上下文格式定位', () => {
    const text = '{\n  "a": 1,\n  "b": \n}'
    const reason = "Unexpected token '}', ...\",\n  \"b\": \n}\" is not valid JSON"
    const pos = locateFromJsonlintReason(reason, text)
    expect(pos).toBe(20)
    const lc = posToLineCol(text, pos)
    expect(lc.line).toBe(4)
    expect(lc.col).toBe(1)
  })
  it('不匹配的 reason 返回 -1', () => {
    expect(locateFromJsonlintReason('some other error', '{"a":1}')).toBe(-1)
    expect(locateFromJsonlintReason('', '')).toBe(-1)
  })
  it('上下文在原文中不存在时返回 -1', () => {
    const reason = "Unexpected token 'x', ...\"zzz-not-exist\"... is not valid JSON"
    expect(locateFromJsonlintReason(reason, '{"a":1}')).toBe(-1)
  })
})

describe('posToLineCol', () => {
  it('行列换算', () => {
    const text = 'ab\ncd\nef'
    expect(posToLineCol(text, 0)).toEqual({ line: 1, col: 1 })
    expect(posToLineCol(text, 3)).toEqual({ line: 2, col: 1 })
    expect(posToLineCol(text, 7)).toEqual({ line: 3, col: 2 })
    expect(posToLineCol(text, 100)).toEqual({ line: 3, col: 3 })
  })
})
