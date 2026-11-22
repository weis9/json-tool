<template>
  <div class="editor" ref="editorHost"></div>
</template>

<script lang="ts">
import { defineComponent, onMounted, onBeforeUnmount, ref, watch, PropType } from 'vue'
import { EditorView, keymap, placeholder, lineNumbers, Decoration, type DecorationSet } from '@codemirror/view'
import { EditorState, StateEffect, StateField, Compartment } from '@codemirror/state'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { HighlightStyle, syntaxHighlighting, indentUnit } from '@codemirror/language'
import { json } from '@codemirror/lang-json'
import { linter, type Diagnostic } from '@codemirror/lint'
import { tags as t } from '@lezer/highlight'
import type { ParseErrorInfo } from '../types'

const jsonHighlight = HighlightStyle.define([
  { tag: t.string, color: 'var(--tok-string)' },
  { tag: t.number, color: 'var(--tok-number)' },
  { tag: t.bool, color: 'var(--tok-boolean)' },
  { tag: t.null, color: 'var(--tok-null)' },
  { tag: t.propertyName, color: 'var(--tok-key)', fontWeight: '600' },
  { tag: [t.punctuation, t.bracket], color: 'var(--tok-punct)' },
  { tag: t.invalid, color: 'var(--error)' }
])

const setErrorLine = StateEffect.define<number | null>()

const errorLineField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(decos: DecorationSet, tr) {
    decos = decos.map(tr.changes)
    for (const e of tr.effects) {
      if (e.is(setErrorLine)) {
        if (e.value === null || e.value < 1) {
          decos = Decoration.none
        } else {
          const lineNo = Math.min(e.value, tr.state.doc.lines)
          const line = tr.state.doc.line(lineNo)
          decos = Decoration.set([Decoration.line({ class: 'cm-error-line' }).range(line.from)])
        }
      }
    }
    return decos
  },
  provide: (f) => EditorView.decorations.from(f)
})

export default defineComponent({
  name: 'JsonEditor',
  props: {
    modelValue: { type: String, required: true },
    errorInfo: { type: Object as PropType<ParseErrorInfo | null>, default: null },
    indent: { type: String, default: '2' },
    theme: { type: String, default: 'dark' },
    showLineNumbers: { type: Boolean, default: true }
  },
  emits: ['update:modelValue', 'paste'],
  setup(props, { emit }) {
    const editorHost = ref<HTMLElement | null>(null)
    let view: EditorView | null = null
    const indentComp = new Compartment()
    const lineNumComp = new Compartment()
    const themeComp = new Compartment()

    function indentFacetValue(indent: string): string {
      if (indent === 'tab') return '\t'
      return new Array(parseInt(indent, 10) + 1).join(' ')
    }

    function buildExtensions() {
      return [
        lineNumComp.of(props.showLineNumbers ? lineNumbers() : []),
        history(),
        keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
        json(),
        EditorView.lineWrapping,
        placeholder('在此粘贴或输入 JSON...'),
        syntaxHighlighting(jsonHighlight),
        indentComp.of(indentUnit.of(indentFacetValue(props.indent))),
        themeComp.of(EditorView.theme({}, { dark: props.theme === 'dark' })),
        errorLineField,
        linter((v) => {
          const err = props.errorInfo
          if (!err || err.pos === undefined || err.pos < 0) return []
          const docLen = v.state.doc.length
          const pos = Math.min(err.pos, docLen)
          if (pos > docLen) return []
          const from = Math.min(pos, docLen)
          const to = Math.min(pos + 1, docLen)
          if (to <= from && from < docLen) {
            const d: Diagnostic = { from, to: from + 1, message: err.message, severity: 'error' }
            return [d]
          }
          if (to > from) return [{ from, to, message: err.message, severity: 'error' } as Diagnostic]
          return []
        }),
        EditorView.updateListener.of((u) => {
          if (u.docChanged) {
            const newValue = u.state.doc.toString()
            if (newValue !== props.modelValue) {
              emit('update:modelValue', newValue)
            }
          }
        })
      ]
    }

    onMounted(() => {
      if (!editorHost.value) return
      const startState = EditorState.create({
        doc: props.modelValue,
        extensions: buildExtensions()
      })
      view = new EditorView({ state: startState, parent: editorHost.value })
      ;(window as any).__jsonEditorView = view
      /* 监听粘贴事件，通知父组件 */
      editorHost.value.addEventListener('paste', () => {
        /* 延迟一帧让 CodeMirror 先处理粘贴内容 */
        requestAnimationFrame(() => emit('paste'))
      })
    })

    onBeforeUnmount(() => {
      if (editorHost.value) {
        editorHost.value.removeEventListener('paste', () => {})
      }
      if (view) {
        view.destroy()
        view = null
        delete (window as any).__jsonEditorView
      }
    })

    watch(
      () => props.modelValue,
      (val) => {
        if (!view) return
        const current = view.state.doc.toString()
        if (val !== current) {
          view.dispatch({
            changes: { from: 0, to: current.length, insert: val },
            selection: { anchor: Math.min(view.state.selection.main.anchor, val.length) },
            scrollIntoView: false
          })
        }
      }
    )

    watch(
      () => props.errorInfo,
      (err) => {
        if (!view) return
        view.dispatch({ effects: setErrorLine.of(err ? err.line : null) })
      },
      { immediate: false }
    )

    watch(
      () => props.indent,
      (val) => {
        if (!view) return
        view.dispatch({ effects: indentComp.reconfigure(indentUnit.of(indentFacetValue(val))) })
      }
    )

    watch(
      () => props.theme,
      (val) => {
        if (!view) return
        view.dispatch({ effects: themeComp.reconfigure(EditorView.theme({}, { dark: val === 'dark' })) })
      }
    )

    watch(
      () => props.showLineNumbers,
      (val) => {
        if (!view) return
        view.dispatch({ effects: lineNumComp.reconfigure(val ? lineNumbers() : []) })
      }
    )

    function focus(): void {
      if (view) view.focus()
    }

    function requestMeasure(): void {
      if (view) view.requestMeasure()
    }

    return { editorHost, focus, requestMeasure }
  }
})
</script>
