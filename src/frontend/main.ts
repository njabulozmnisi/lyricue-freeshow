// ----- FreeShow -----
// Svelte app entry point

import * as Sentry from "@sentry/electron/renderer"
import { mount } from "svelte"
import App from "./App.svelte"
import { ERROR_FILTER } from "./utils/common"

// error reporting
Sentry.init({
    dsn: "https://5d1069c3cb6faaa6e7ad0d9dc0145361@o4510419080445952.ingest.us.sentry.io/4510419082346496",
    beforeSend(event) {
        // filter out known non-critical errors
        const errorMessage = event.exception?.values?.[0]?.value || ""
        const shouldFilter = ERROR_FILTER.some((filter) => errorMessage.includes(filter))
        return shouldFilter ? null : event
    }
})

// LyriCue fork patch — initialise LyriCue's renderer-side modules.
// Dynamic import so an absent @lyricue package (e.g. a partial install during development)
// does not break the FreeShow boot. The init is a no-op if LyriCue isn't installed.
// See architecture.md §7.1 ("Files Touched in FreeShow Core").
// @ts-ignore -- subpath only resolvable under moduleResolution: nodenext (runtime is fine)
import("@lyricue/fork/frontend")
    .then((m) => {
        if (typeof m?.initLyriCueFrontend === "function") return m.initLyriCueFrontend()
        console.warn("[lyricue] @lyricue/fork/frontend loaded but initLyriCueFrontend not exported")
        return undefined
    })
    .then(() => console.info("[lyricue] fork-mode frontend initialised"))
    .catch((err) => {
        // LyriCue not present or failed to initialise; FreeShow continues as standard.
        console.warn("[lyricue] fork-mode frontend init skipped:", err?.message || err)
    })

const app = mount(App, { target: document.body })

export default app
