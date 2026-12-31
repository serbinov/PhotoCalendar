'use client';

import { useEffect, useRef } from 'react';
import type { TextNode } from '@/types';
import { fontWeightOf, withEvenDigits } from '@/core/editor/fonts';
import { textSpans } from '@/core/editor/textRuns';

export interface CanvasTextSelection {
  start: number;
  end: number;
}

interface CanvasTextEditorProps {
  node: TextNode;
  rect: { x: number; y: number; w: number; h: number };
  fontPx: number;
  selection: CanvasTextSelection;
  onTextChange: (text: string) => void;
  onSelectionChange: (range: CanvasTextSelection) => void;
  onClose: () => void;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function buildHtml(text: string, runs: TextNode['runs'], fallback: string): string {
  return textSpans(text, runs, fallback)
    .map((span) => `<span style="color:${escapeHtml(span.color)}">${escapeHtml(span.text)}</span>`)
    .join('');
}

function selectionOffsets(root: HTMLElement): CanvasTextSelection | null {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return null;
  const { anchorNode, focusNode } = selection;
  if (!anchorNode || !focusNode) return null;
  if (!root.contains(anchorNode) || !root.contains(focusNode)) return null;
  const range = selection.getRangeAt(0);
  const beforeStart = document.createRange();
  beforeStart.selectNodeContents(root);
  beforeStart.setEnd(range.startContainer, range.startOffset);
  const beforeEnd = document.createRange();
  beforeEnd.selectNodeContents(root);
  beforeEnd.setEnd(range.endContainer, range.endOffset);
  const start = beforeStart.toString().length;
  const end = beforeEnd.toString().length;
  return { start: Math.min(start, end), end: Math.max(start, end) };
}

function setSelectionOffsets(root: HTMLElement, range: CanvasTextSelection): void {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let index = 0;
  let startNode: Text | null = null;
  let endNode: Text | null = null;
  let startOffset = 0;
  let endOffset = 0;
  let node = walker.nextNode() as Text | null;
  while (node) {
    const length = node.data.length;
    if (!startNode && range.start <= index + length) {
      startNode = node;
      startOffset = Math.max(0, range.start - index);
    }
    if (!endNode && range.end <= index + length) {
      endNode = node;
      endOffset = Math.max(0, range.end - index);
      break;
    }
    index += length;
    node = walker.nextNode() as Text | null;
  }
  const selection = window.getSelection();
  if (!selection) return;
  const next = document.createRange();
  if (startNode) next.setStart(startNode, Math.min(startNode.data.length, startOffset));
  else next.selectNodeContents(root);
  if (endNode) next.setEnd(endNode, Math.min(endNode.data.length, endOffset));
  else next.setEnd(next.endContainer, next.endOffset);
  selection.removeAllRanges();
  selection.addRange(next);
}

function insertPlainText(text: string): void {
  const selection = window.getSelection();
  if (!selection || selection.rangeCount === 0) return;
  const range = selection.getRangeAt(0);
  range.deleteContents();
  const node = document.createTextNode(text);
  range.insertNode(node);
  range.setStartAfter(node);
  range.setEndAfter(node);
  selection.removeAllRanges();
  selection.addRange(range);
}

export function CanvasTextEditor({
  node,
  rect,
  fontPx,
  selection,
  onTextChange,
  onSelectionChange,
  onClose,
}: CanvasTextEditorProps) {
  const editorRef = useRef<HTMLDivElement>(null);
  const htmlRef = useRef('');
  const selectionRef = useRef(selection);

  useEffect(() => {
    selectionRef.current = selection;
  }, [selection]);

  useEffect(() => {
    const element = editorRef.current;
    if (!element) return;
    if (document.activeElement === element) return;
    const html = buildHtml(node.text, node.runs, node.color);
    if (html === htmlRef.current) return;
    element.innerHTML = html;
    htmlRef.current = html;
    if (selectionRef.current.end > selectionRef.current.start) {
      setSelectionOffsets(element, selectionRef.current);
    }
  }, [node.text, node.runs, node.color]);

  useEffect(() => {
    const element = editorRef.current;
    if (!element) return;
    element.focus({ preventScroll: true });
    if (selectionRef.current.end > selectionRef.current.start) return;
    const range = document.createRange();
    range.selectNodeContents(element);
    range.collapse(false);
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(range);
  }, []);

  const reportSelection = () => {
    const element = editorRef.current;
    if (!element) return;
    const range = selectionOffsets(element);
    if (range) onSelectionChange(range);
  };

  const handleInput = () => {
    const element = editorRef.current;
    if (!element) return;
    onTextChange(element.textContent ?? '');
    requestAnimationFrame(reportSelection);
  };

  return (
    <div
      className="absolute z-[100001] overflow-hidden"
      style={{
        left: `${rect.x * 100}%`,
        top: `${rect.y * 100}%`,
        width: `${rect.w * 100}%`,
        height: `${rect.h * 100}%`,
        transform: `rotate(${node.transform.rotation}deg)`,
        transformOrigin: 'center',
        display: 'flex',
        alignItems:
          node.verticalAlign === 'middle'
            ? 'center'
            : node.verticalAlign === 'bottom'
              ? 'flex-end'
              : 'flex-start',
        outline: '2px dashed var(--primary)',
      }}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          event.preventDefault();
          editorRef.current?.focus();
        }
      }}
    >
      <div
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        spellCheck={false}
        role="textbox"
        aria-multiline="true"
        className="w-full cursor-text whitespace-pre-wrap break-words outline-none"
        style={{
          fontFamily: withEvenDigits(node.fontFamily),
          fontSize: `${Math.max(4, fontPx)}px`,
          lineHeight: node.lineHeight,
          color: node.color,
          textAlign: node.align,
          fontWeight: fontWeightOf(node.bold, node.fontWeight),
          fontStyle: node.italic ? 'italic' : 'normal',
          textDecoration: node.underline ? 'underline' : 'none',
          caretColor: node.color,
          overflowWrap: 'break-word',
          wordBreak: 'break-word',
          minHeight: '1em',
        }}
        onInput={handleInput}
        onMouseUp={reportSelection}
        onKeyUp={reportSelection}
        onPaste={(event) => {
          event.preventDefault();
          const text = event.clipboardData.getData('text/plain');
          if (!text) return;
          insertPlainText(text);
          handleInput();
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.preventDefault();
            onClose();
            return;
          }
          if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
            event.preventDefault();
            onClose();
            return;
          }
          if (event.key === 'Enter') {
            event.preventDefault();
            insertPlainText('\n');
            handleInput();
          }
        }}
      />
    </div>
  );
}
