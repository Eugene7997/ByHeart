import { useEffect, useState, type ReactNode } from 'react'
import { useDropzone, type FileRejection } from 'react-dropzone'
import type {
  AcceptedFileTypes,
  IngestResult,
  Script,
} from '../../shared/scriptApi'
import './ScriptLoader.css'
import Teleprompter from '../teleprompter/Teleprompter'

type LoadState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'loaded'; script: Script; remountKey: number }
  | { status: 'error'; message: string }

function ScriptLoader({
  onMicInUseChange,
}: {
  onMicInUseChange: (micInUse: boolean) => void
}) {
  const [state, setState] = useState<LoadState>({ status: 'idle' })
  const [accept, setAccept] = useState<AcceptedFileTypes | null>(null)
  const [noItemsDragged, setNoItemsDragged] = useState(0)

  useEffect(() => {
    window.scripts.acceptedFileTypes().then(setAccept)
  }, [])

  async function load(request: () => Promise<IngestResult>) {
    const previous = state
    setState({ status: 'loading' })
    const result = await request()
    switch (result.status) {
      case 'ok':
        setState({ status: 'loaded', script: result.script, remountKey: Date.now() })
        break
      case 'canceled':
        setState(previous)
        break
      case 'error':
        setState({ status: 'error', message: result.message })
        break
    }
  }

  // One handler for both outcomes. With multiple: false, react-dropzone accepts
  // the first file and rejects the rest, so onDropAccepted and onDropRejected
  // would both fire for a multi-file drop.
  function onDrop(accepted: File[], rejected: FileRejection[]) {
    const files = [...accepted, ...rejected.map((r) => r.file)]
    if (files.length === 0) return
    if (files.length > 1) {
      setState({ status: 'error', message: 'Drop one script at a time.' })
      return
    }
    // A rejected single file has an unsupported type. The main process refuses
    // it before reading anything and owns the wording, so let it explain.
    load(() => window.scripts.ingestDroppedFile(files[0]))
  }

  // Note: react-dropzone adds a `path` property to dropped files, but it is
  // only "./name.txt". The preload resolves the real path with webUtils.
  const { getRootProps, isDragActive, isDragReject } = useDropzone({
    accept: accept ?? undefined,
    multiple: false,
    // Opening goes through the native dialog in the main process instead.
    noClick: true,
    noKeyboard: true,
    // Pasted files may not map to a real path on disk. Revisit if wanted.
    noPaste: true,
    disabled: accept === null || state.status === 'loading',
    onDragEnter: (e) => setNoItemsDragged(e.dataTransfer?.items.length ?? 0),
    onDrop,
  })

  const formats = accept ? [...new Set(Object.values(accept).flat())] : []
  const hoverMessage =
    noItemsDragged > 1
      ? 'Drop one script at a time'
      : isDragReject
        ? `Only ${formats.join(', ')} files are supported`
        : 'Drop to load script'

  const openScriptButton = (
    <button
      type="button"
      onClick={() => load(window.scripts.open)}
    >
      Open script…
    </button>
  )

  return (
    <section
      {...getRootProps({
        className: `ingest${isDragActive ? ' is-dragging' : ''}`,
      })}
    >
      <header className="ingest-header">
        <img src="./favicon.svg" alt="" />
        <h1>ByHeart</h1>
      </header>

      {state.status === 'loading' && <p className="status">Reading file…</p>}

      {state.status === 'error' && (
        <p className="status error" role="alert">
          {state.message}
        </p>
      )}

      {(state.status === 'idle' || state.status === 'error') && (
        <div className="drop-hint">
          <h2>Drop a script here</h2>
          {formats.length > 0 && <p>Supported: {formats.join(', ')}</p>}
          {openScriptButton}
        </div>
      )}

      {state.status === 'loaded' && (
        <ScriptPreview
          key={state.remountKey}
          script={state.script}
          openScriptButton={openScriptButton}
          onMicInUseChange={onMicInUseChange}
        />
      )}

      {isDragActive && (
        <div
          className={`drop-overlay${isDragReject ? ' is-reject' : ''}`}
          aria-hidden="true"
        >
          {hoverMessage}
        </div>
      )}
    </section>
  )
}

function plural(n: number, word: string) {
  return `${n} ${word}${n === 1 ? '' : 's'}`
}

function ScriptPreview({
  script,
  openScriptButton,
  onMicInUseChange,
}: {
  script: Script
  openScriptButton: ReactNode
  onMicInUseChange: (micInUse: boolean) => void
}) {
  return (
    <div className="preview">
      <div className="about">
        <h2 title={script.title}>{script.title}</h2>
        <p>
          .{script.format}, {plural(script.paragraphs.length, 'paragraph')},{' '}
          {plural(script.wordCount, 'word')}
        </p>
      </div>
      <Teleprompter
        script={script}
        openScriptButton={openScriptButton}
        onMicInUseChange={onMicInUseChange}
      />
    </div>
  )
}

export default ScriptLoader
