import { makeApp, settings } from './app.js'
import { openStore } from './storage.js'

const config = settings(process.env)
// Generate temporary local credentials instead of shipping passwords.
if (!config.prod)
  for (const [name, pw] of Object.entries(config.passwords)) {
    if (!process.env[name.toUpperCase() + '_PASSWORD'])
      console.log('Temporary local login', name, pw)
  }
const port = Number(process.env.PORT || 4000)
try {
  const store = await openStore(process.env.MONGODB_URI)
  const app = await makeApp(store, config)
  const server = app.listen(port, config.prod ? '0.0.0.0' : '127.0.0.1', () =>
    console.log('RackPilot on port ' + port + ' (' + config.database + ')'),
  )
  for (const sig of ['SIGTERM', 'SIGINT'])
    process.on(sig, () =>
      server.close(async () => {
        await store.close()
        process.exit()
      }),
    )
} catch {
  console.error('Startup failed. Check database credentials, permissions and network access.')
  process.exit(1)
}
