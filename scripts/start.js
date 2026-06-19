const { spawn, execSync } = require("child_process")
const path = require("path")

// Set environment variables
process.env.NODE_ENV = "development"

console.log("Starting FreeShow development environment...")

// Kill any process on port 3000
try {
    execSync("npx kill-port 3000", { stdio: "pipe" })
    console.log("Cleared port 3000")
} catch (e) {
    // Port might not be in use, that's okay
}

// Run prestart script
const preBuild = spawn("node", ["scripts/preBuild.js"], {
    stdio: "inherit",
    shell: false,
    env: process.env
})

preBuild.on("close", (code) => {
    if (code !== 0) {
        console.error("Pre-build script failed")
        process.exit(code)
    }

    // Skip the optional server-bundle build when FREESHOW_SKIP_SERVERS=1 is set.
    // The "servers" here are the web-remote control surfaces (remote/stage/controller/
    // output_stream Svelte apps); the desktop Electron app boots without them.
    // LyriCue's fork-mode boot only needs the main Electron app + the frontend Vite dev
    // server; skipping the optional server bundles avoids the workspace-hoisting
    // resolution failure for @sveltejs/vite-plugin-svelte that the server vite config
    // hits in this monorepo layout.
    const skipServers = process.env.FREESHOW_SKIP_SERVERS === "1"
    if (skipServers) {
        console.log("Pre-build complete, skipping server-files build (FREESHOW_SKIP_SERVERS=1)")
    } else {
        console.log("Pre-build complete, building server files...")
    }

    const continueAfterServers = (serverCode) => {
        if (serverCode !== 0) {
            console.error("Server build failed")
            process.exit(serverCode)
        }

        if (!skipServers) console.log("Server files built, starting development servers...")
        else console.log("Skipping server-files watch; starting Vite + Electron only.")

        // Start Vite
        const vite = spawn("npx", ["vite"], {
            stdio: "inherit",
            shell: true,
            env: process.env
        })

        // Start server watch mode (only when servers were built)
        const serverWatch = skipServers
            ? null
            : spawn("node", ["scripts/vite/watchServers.js"], {
                  stdio: "inherit",
                  shell: false,
                  env: process.env
              })

        // Start Electron build and watch
        setTimeout(() => {
            console.log("Starting Electron...")
            const electron = spawn("npm", ["run", "start:electron"], {
                stdio: "inherit",
                shell: true,
                env: process.env
            })

            electron.on("error", (err) => {
                console.error("Failed to start Electron:", err)
            })
        }, 5000) // Give Vite more time to start

        vite.on("error", (err) => {
            console.error("Failed to start Vite:", err)
        })

        if (serverWatch) {
            serverWatch.on("error", (err) => {
                console.error("Failed to start server watch:", err)
            })
        }

        // Handle process termination
        process.on("SIGINT", () => {
            console.log("\nShutting down development servers...")
            vite.kill()
            if (serverWatch) serverWatch.kill()
            process.exit(0)
        })
    }

    if (skipServers) {
        continueAfterServers(0)
    } else {
        const buildServers = spawn("node", ["scripts/vite/createServerFiles.js"], {
            stdio: "inherit",
            shell: false,
            env: { ...process.env, NODE_ENV: "development" }
        })
        buildServers.on("close", continueAfterServers)
    }
})
