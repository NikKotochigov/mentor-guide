#!/usr/bin/env node
// Проверка относительных ссылок и якорей в Markdown-файлах репозитория.
// Без зависимостей, работает на Node 16+.
// Запуск из корня репозитория: node .cursor/scripts/check-links.mjs
// Вывод битых ссылок: file:line -> target. Код выхода 1, если есть битые, иначе 0.

'use strict';

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SKIP_DIRS = new Set(['.git', '.cursor', 'node_modules']);

function collectMarkdown(dir, out) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) collectMarkdown(path.join(dir, entry.name), out);
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) {
      out.push(path.join(dir, entry.name));
    }
  }
  return out;
}

// GitHub-подобный slug заголовка.
function slugify(text) {
  let s = text.trim().toLowerCase();
  s = s.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1'); // ссылки в заголовке -> текст
  s = s.replace(/<[^>]+>/g, ''); // html-теги
  s = s.replace(/[`*_~]/g, '');
  let out = '';
  for (const ch of s) {
    if (/[\p{L}\p{N}\-_ ]/u.test(ch)) out += ch;
  }
  return out.replace(/ /g, '-');
}

const anchorCache = new Map();

// Множество якорей файла: заголовки (с суффиксами -1, -2 для повторов), явные id/name, для не-md null.
function anchorsOf(file) {
  if (anchorCache.has(file)) return anchorCache.get(file);
  let result = null;
  if (file.toLowerCase().endsWith('.md')) {
    result = new Set();
    const lines = stripCode(fs.readFileSync(file, 'utf8').split(/\r?\n/));
    const seen = new Map();
    for (const line of lines) {
      if (line === null) continue;
      const m = /^ {0,3}#{1,6}\s+(.*?)\s*#*\s*$/.exec(line);
      if (m) {
        const base = slugify(m[1]);
        const n = seen.get(base) || 0;
        seen.set(base, n + 1);
        result.add(n === 0 ? base : base + '-' + n);
      }
      const ids = line.matchAll(/\b(?:id|name)=["']([^"']+)["']/g);
      for (const id of ids) result.add(id[1].toLowerCase());
    }
  }
  anchorCache.set(file, result);
  return result;
}

// Заменяет строки внутри fenced code blocks на null.
function stripCode(lines) {
  let fence = null; // { ch, len }
  return lines.map((line) => {
    const m = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line);
    if (fence) {
      if (m && m[1][0] === fence.ch && m[1].length >= fence.len && m[2].trim() === '') fence = null;
      return null;
    }
    if (m && !(m[1][0] === '`' && m[2].includes('`'))) {
      fence = { ch: m[1][0], len: m[1].length };
      return null;
    }
    return line;
  });
}

// Убирает inline-код, сохраняя длину строки.
function stripInlineCode(line) {
  return line.replace(/(`+)([\s\S]*?)\1/g, (all) => ' '.repeat(all.length));
}

function isExternal(target) {
  return /^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith('//');
}

function safeDecode(s) {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

const broken = [];
let checked = 0;

function checkTarget(file, lineNo, rawTarget) {
  let target = rawTarget.trim();
  if (target.startsWith('<') && target.endsWith('>')) target = target.slice(1, -1);
  if (!target || isExternal(target)) return;
  if (target.startsWith('/')) return; // абсолютные пути сайта не проверяем

  checked++;
  const hashIdx = target.indexOf('#');
  const pathPart = hashIdx === -1 ? target : target.slice(0, hashIdx);
  const anchor = hashIdx === -1 ? '' : safeDecode(target.slice(hashIdx + 1)).toLowerCase();
  const rel = pathPart.split('?')[0];

  const resolved = rel === '' ? file : path.resolve(path.dirname(file), safeDecode(rel));
  const display = path.relative(ROOT, file).split(path.sep).join('/');

  if (!fs.existsSync(resolved)) {
    broken.push(display + ':' + lineNo + ' -> ' + target);
    return;
  }
  if (anchor) {
    const stat = fs.statSync(resolved);
    const mdFile = stat.isDirectory() ? path.join(resolved, 'README.md') : resolved;
    if (!fs.existsSync(mdFile)) return;
    const anchors = anchorsOf(mdFile);
    if (anchors && !anchors.has(anchor)) {
      broken.push(display + ':' + lineNo + ' -> ' + target + ' (якорь не найден)');
    }
  }
}

const LINK_RE = /!?\[[^\]\n]*\]\(\s*(<[^>\n]*>|[^)\s\n]+)(?:\s+(?:"[^"\n]*"|'[^'\n]*'|\([^)\n]*\)))?\s*\)/g;
const REF_DEF_RE = /^ {0,3}\[[^\]\n]+\]:\s*(<[^>\n]*>|\S+)/;

for (const file of collectMarkdown(ROOT, []).sort()) {
  const lines = stripCode(fs.readFileSync(file, 'utf8').split(/\r?\n/));
  lines.forEach((raw, i) => {
    if (raw === null) return;
    const line = stripInlineCode(raw);
    const def = REF_DEF_RE.exec(line);
    if (def) checkTarget(file, i + 1, def[1]);
    for (const m of line.matchAll(LINK_RE)) checkTarget(file, i + 1, m[1]);
  });
}

if (broken.length) {
  console.log('Битые ссылки (' + broken.length + '):');
  for (const b of broken) console.log(b);
  process.exit(1);
} else {
  console.log('Битых ссылок нет. Проверено относительных ссылок: ' + checked + '.');
  process.exit(0);
}
