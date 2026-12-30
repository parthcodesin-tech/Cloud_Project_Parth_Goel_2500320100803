import { readFileSync, writeFileSync } from 'node:fs'
const dir = 'frontend/offline/'
const read = (path) => readFileSync(dir + path, 'utf8')
const html = read('index.html')
  .replace(
    /<script [^>]*src="\/([^"]+)"><\/script>/,
    (_, path) =>
      '<script type="module">' + read(path).replace(/<\/script/gi, '<\\/script') + '</script>',
  )
  .replace(
    /<link rel="stylesheet" [^>]*href="\/([^"]+)">/,
    (_, path) => '<style>' + read(path) + '</style>',
  )
if (!html.includes('<style>') || !html.includes('<script type="module">'))
  throw new Error('Missing assets')
const terms = read('NOTICES.txt').replaceAll('--', '- -')
writeFileSync(dir + 'RackPilot-Demo.html', html + '\n<!-- Third-party licenses\n' + terms + '\n-->')
