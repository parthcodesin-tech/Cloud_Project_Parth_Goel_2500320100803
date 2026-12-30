import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
// Include the licenses of dependencies in the distributable browser bundle.
export function notices() {
  return {
    name: 'rackpilot-notices',
    apply: 'build',
    generateBundle(_, bundle) {
      const dirs = new Set([
        'node_modules/@fontsource-variable/inter',
        'node_modules/@fontsource/ibm-plex-mono',
      ])
      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== 'chunk') continue
        for (const id of Object.keys(chunk.modules)) {
          const name = id.replaceAll('\\', '/').split('/node_modules/').pop()
          if (name === id || !id.includes('node_modules')) continue
          dirs.add(
            'node_modules/' +
              name
                .split('/')
                .slice(0, name.startsWith('@') ? 2 : 1)
                .join('/'),
          )
        }
      }
      const blocks = []
      for (const dir of [...dirs].sort()) {
        if (!existsSync(join(dir, 'package.json'))) continue
        const meta = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
        const file = readdirSync(dir).find((f) => /^(license|licence|copying)(\..*)?$/i.test(f))
        const terms = file ? readFileSync(join(dir, file), 'utf8') : meta.license
        blocks.push(meta.name + ' ' + meta.version + '\n' + terms)
      }
      this.emitFile({ type: 'asset', fileName: 'NOTICES.txt', source: blocks.join('\n\n') })
    },
  }
}
