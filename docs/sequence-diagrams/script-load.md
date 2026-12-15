# Script: load

The user opens a script with the button, or drops a file on the window.

```mermaid
sequenceDiagram
    autonumber
    actor User
    participant Loader as Main window<br/>ScriptLoader.tsx
    participant Main as Main process<br/>scriptIpc.ts
    participant Ingestion as Ingestion<br/>ingestion/index.ts

    alt open button
        User->>Loader: click Open script
        Loader->>Main: scripts.open
        Main->>User: show native file dialog
    else drag and drop
        User->>Loader: drop file
        Loader->>Main: scripts.ingestDroppedFile (path)
    end

    opt got a path
        Main->>Ingestion: ingestFile(path)
        Ingestion->>Ingestion: check type and size
        Ingestion->>Ingestion: read and parse
        Ingestion-->>Main: script or error
    end
    Main-->>Loader: ok, canceled or error
    Loader->>Loader: show result
```

1. [ScriptLoader.tsx:98](../../src/ui/scripts/ScriptLoader.tsx#L98) User click button.
2. [ScriptLoader.tsx:29](../../src/ui/scripts/ScriptLoader.tsx#L29) Show loading, ask main. Old script leave screen while loading, so its mic turn off.
3. [scriptIpc.ts:44](../../src/electron/scripts/scriptIpc.ts#L44) Main open file picker. User cancel? Skip to 10.
4. [ScriptLoader.tsx:46](../../src/ui/scripts/ScriptLoader.tsx#L46) User drop file. More than one? Show error, stop.
5. [ScriptLoader.tsx:55](../../src/ui/scripts/ScriptLoader.tsx#L55) Send file. Preload swap it for real path on disk. Loading same as 2.
6. [scriptIpc.ts:45](../../src/electron/scripts/scriptIpc.ts#L45) Have path, go read it. Drop do same at line 55.
7. [index.ts:63](../../src/electron/scripts/ingestion/index.ts#L63) Find parser by extension. Unknown type or file too big? Error.
8. [index.ts:87](../../src/electron/scripts/ingestion/index.ts#L87) Read file, parser turn it to text, then build script.
9. [index.ts:109](../../src/electron/scripts/ingestion/index.ts#L109) Never throw. Always give ok or error with message.
10. [scriptIpc.ts:55](../../src/electron/scripts/scriptIpc.ts#L55) Pass result back to window.
11. [ScriptLoader.tsx:30](../../src/ui/scripts/ScriptLoader.tsx#L30) Ok = show script. Canceled = put old script back, but reading position start over. Error = show message.

## Notes

- Preload not shown, except for path swap in step 5.
