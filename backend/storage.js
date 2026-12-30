import { MongoClient } from 'mongodb'
import { mkdirSync, existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { initial, Issue } from './services/engine.js'

// Each workspace is a single consistency boundary. Only write if the caller
// still holds the current revision, so concurrent allocations cannot overbook.
export async function openStore(uri, dir = 'backend/data/nimbuslab') {
  if (uri) {
    const client = new MongoClient(uri, { serverSelectionTimeoutMS: 6000, maxPoolSize: 8 })
    await client.connect()
    const db = client.db('rackpilot')
    const collection = db.collection('nimbuslab_workspaces')
    for (const key of ['main', 'evaluation']) {
      await collection.updateOne(
        { _id: key },
        { $setOnInsert: initial(key === 'evaluation') },
        { upsert: true },
      )
    }
    return {
      ping: () => db.command({ ping: 1 }),
      read: (key) => collection.findOne({ _id: key }, { projection: { _id: 0 } }),
      async save(key, state, expected) {
        const result = await collection.replaceOne({ _id: key, revision: expected }, state)
        if (!result.matchedCount) throw stale()
      },
      close: () => client.close(),
    }
  }
  // Local development only. Single Node process, atomic file replacement.
  mkdirSync(dir, { recursive: true })
  const file = (key) => join(dir, key + '.json')
  function write(key, s) {
    writeFileSync(file(key) + '.tmp', JSON.stringify(s), { mode: 0o600 })
    renameSync(file(key) + '.tmp', file(key))
  }
  for (const key of ['main', 'evaluation'])
    if (!existsSync(file(key))) write(key, initial(key === 'evaluation'))
  const read = (key) => JSON.parse(readFileSync(file(key), 'utf8'))
  return {
    read,
    ping: () => read('main'),
    save(key, state, expected) {
      if (read(key).revision !== expected) throw stale()
      write(key, state)
    },
    close() {},
  }
}
export const stale = () =>
  new Issue('Workspace changed. Refreshed the data. Please try again.', 409)
