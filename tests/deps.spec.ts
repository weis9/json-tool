import { describe, it, expect } from 'vitest'
import Ajv from 'ajv'
import { JSONPath } from 'jsonpath-plus'
import Differ from 'json-diff-kit/dist/differ'
import { parse as jsonlintParse } from '@prantlf/jsonlint'

describe('依赖库行为验证', () => {
  it('jsonlint 解析合法 JSON', () => {
    expect(jsonlintParse('{"a":1}')).toEqual({ a: 1 })
  })
  it('jsonlint 错误消息含位置信息（最后一行）', () => {
    try {
      jsonlintParse('{\n"a": 1,\n}')
      throw new Error('should not reach')
    } catch (e: any) {
      const lines = String(e.message).split('\n')
      const last = lines[lines.length - 1]
      expect(last).toMatch(/at position \d+/)
    }
  })
  it('ajv 校验与错误输出', () => {
    const ajv = new Ajv({ allErrors: true, strict: false, logger: false })
    const validate = ajv.compile({ type: 'object', properties: { a: { type: 'integer' } }, required: ['a', 'b'] })
    expect(validate({ a: 1, b: 2 })).toBe(true)
    expect(validate({ a: 'x' })).toBe(false)
    const missing = (validate.errors || []).find((e) => e.keyword === 'required')
    expect(missing).toBeTruthy()
    const typeErr = (validate.errors || []).find((e) => e.keyword === 'type')
    expect(typeErr?.instancePath).toBe('/a')
  })
  it('jsonpath-plus 常用表达式', () => {
    const data = { author: { name: 'n' }, items: [{ id: 1 }, { id: 2 }] }
    expect(JSONPath({ path: '$.author.name', json: data })).toEqual(['n'])
    expect(JSONPath({ path: '$.items[*].id', json: data })).toEqual([1, 2])
    expect(JSONPath({ path: '$..id', json: data })).toEqual([1, 2])
    expect(JSONPath({ path: '$', json: data })).toEqual([data])
    expect(JSONPath({ path: "$['author']['name']", json: data })).toEqual(['n'])
  })
  it('Differ 结构化 diff', () => {
    const differ = new Differ({})
    const [l, r] = differ.diff({ a: 1, b: 2 }, { a: 1, c: 3 }) as any[]
    expect(l.some((x: any) => x.type === 'remove')).toBe(true)
    expect(r.some((x: any) => x.type === 'add')).toBe(true)
    const [l2, r2] = differ.diff({ a: 1 }, { a: 1 }) as any[]
    expect(l2.every((x: any) => x.type === 'equal')).toBe(true)
    expect(r2.every((x: any) => x.type === 'equal')).toBe(true)
  })
})
