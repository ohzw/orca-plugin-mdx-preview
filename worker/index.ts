import type { Disposable, OrcaWorkerApi } from 'orca/worker'
import '../shared/protocol'
import type { ImageRequestOutput, LocateOutput } from '../shared/protocol'
import { resolveAndReadImage } from './images'
import { RootFileIndexer } from './indexer'
import { isValidFingerprint, locateDocumentByFingerprint, verifyKnownLocation } from './locate'
import { RecentDirectoriesStore } from './mru'
import { RemoteImageFetcher } from './remote'
import { DynamicScopeRegistry, RootsCache } from './roots'

const disposables: Disposable[] = []

async function readLoadRemoteImagesSetting(orca: OrcaWorkerApi): Promise<boolean> {
  try {
    const val = await orca.settings.get('loadRemoteImages')
    return typeof val === 'boolean' ? val : true
  } catch {
    return true
  }
}

export default function activate(orca: OrcaWorkerApi): void {
  const rootsCache = new RootsCache()
  const indexer = new RootFileIndexer()
  const remoteFetcher = new RemoteImageFetcher()
  const mruStore = new RecentDirectoriesStore(orca.storage)
  const dynamicScopes = new DynamicScopeRegistry()

  disposables.push(
    orca.settings.onDidChange((change) => {
      if (change.key === 'extraFolders') {
        rootsCache.invalidate()
        indexer.invalidate()
      }
      if (change.key === 'extraFolders' || change.key === 'loadRemoteImages') {
        try {
          orca.panels.post('mdx.settingsChanged', { key: change.key })
        } catch {
          // No open panels or post unavailable
        }
      }
    })
  )

  disposables.push(
    orca.panels.handle('mdx.locate', async (input): Promise<LocateOutput> => {
      if (!input || !isValidFingerprint(input.fingerprint)) {
        return { files: [], root: null }
      }
      const roots = await rootsCache.get(orca)
      const options = { orca, mruStore, dynamicScopes }
      return input.known === undefined
        ? locateDocumentByFingerprint(input.fingerprint, roots, indexer, options)
        : verifyKnownLocation(input.fingerprint, input.known, roots, options)
    })
  )

  disposables.push(
    orca.panels.handle('mdx.image', async (input): Promise<ImageRequestOutput> => {
      if (!input || typeof input.src !== 'string') {
        return { status: 'missing', reason: 'not-found' }
      }
      const [roots, loadRemoteImages, mruEntries] = await Promise.all([
        rootsCache.get(orca),
        readLoadRemoteImagesSetting(orca),
        mruStore.list()
      ])
      return resolveAndReadImage(input, {
        roots,
        indexer,
        remoteFetcher,
        loadRemoteImages,
        dynamicScopes: dynamicScopes.list(),
        mruEntries
      })
    })
  )
}

export function deactivate(): void {
  for (const d of disposables.splice(0)) {
    try {
      d.dispose()
    } catch {
      // Ignore cleanup errors
    }
  }
}
