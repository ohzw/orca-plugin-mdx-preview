export interface PreviewSession {
  readonly value: string
  readonly readOnly: true
  onReplace(handler: (text: string) => void): { dispose(): void }
  dispose(): void
}

/**
 * Starts a strictly read-only document session with Orca.
 * Subscribes to external file updates without ever calling `change` or `applyEdit`.
 */
export async function startPreview(): Promise<PreviewSession> {
  const doc = orca.document
  if (!doc) {
    throw new Error('MDX Preview must run inside an Orca custom editor frame.')
  }

  const session = await doc.session<string>({
    decode: (content) => (content.kind === 'text' ? content.text : '')
  })

  return {
    get value(): string {
      return session.value
    },
    readOnly: true,
    onReplace(handler: (text: string) => void) {
      return session.onReplace(handler)
    },
    dispose() {
      session.dispose()
    }
  }
}
