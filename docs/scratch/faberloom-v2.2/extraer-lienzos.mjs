#!/usr/bin/env node
// Extrae de la propuesta de pantallas lo que la ficha necesita: título, chips,
// paneles, variantes y estado frente al código. La carpeta se pasa por argv.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'

const dir = resolve(process.argv[2] ?? '.')
const outPath = resolve(process.argv[3] ?? join(dir, 'lienzos-digest.json'))
const files = readdirSync(dir)
  .filter((name) => /^SP_(F\d\d|N\d)\.dc\.html$/.test(name))
  .sort()

const clean = (html) =>
  html
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/[ \t]+/g, ' ')
    .replace(/\s*\n\s*/g, '\n')
    .trim()

const raw = readFileSync(join(dir, 'Main.dc.html'), 'utf8')
const indexRows = [...raw.matchAll(/<a href="(SP_[^"]+)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => {
  const text = clean(m[2])
  const variants = /(\d+) variantes/.exec(text)
  return { file: m[1], text, variants: variants ? Number(variants[1]) : null }
})

const out = []
for (const file of files) {
  const html = readFileSync(join(dir, file), 'utf8')
  const title = /<title>([^<]*)<\/title>/.exec(html)?.[1]?.trim() ?? ''
  const chips = [...html.matchAll(/<span class="chip[^"]*">([\s\S]*?)<\/span>/g)].map((m) => clean(m[1]))
  const panels = [...html.matchAll(/<div class="panel">([\s\S]*?)<\/div>\s*(?=<div class="panel">|<div class="sec">|<div class="cols"|<\/div><\/div>)/g)]
    .map((m) => clean(m[1]))
    .filter(Boolean)
  const heading = [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)].map((m) => clean(m[1]))
  const estados = /compatible (\d+)[^<]*?ajustar (\d+)[^<]*?bloquead[oa] (\d+)(?:[^<]*?prototipo (\d+))?/i.exec(clean(html))
  const index = indexRows.find((row) => row.file === file)
  out.push({
    id: file.replace(/^SP_|\.dc\.html$/g, ''),
    file,
    title: clean(title),
    heading,
    chips,
    index: index ? index.text : null,
    variants: index?.variants ?? null,
    codeState: estados
      ? {
          compatible: Number(estados[1]),
          ajustar: Number(estados[2]),
          bloqueada: Number(estados[3]),
          prototipo: estados[4] ? Number(estados[4]) : 0,
        }
      : null,
    panels,
  })
}

const total = out.reduce((sum, item) => sum + (item.variants ?? 0), 0)
writeFileSync(outPath, JSON.stringify({ count: out.length, total, items: out }, null, 2))
console.log(`lienzos=${out.length} variantes=${total}`)
for (const item of out) {
  console.log(`${item.id} | ${item.variants} variantes | ${item.title}`)
}
