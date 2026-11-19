import { rmSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'

// Retry transient directory cleanup failures; never keep stale build artifacts.
const app = process.argv.includes('--app');
const outDir = fileURLToPath(new URL(app ? '../dist-app/' : '../dist/', import.meta.url));
rmSync(outDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
const baseArg = process.argv.slice(2).find(value => !value.startsWith('--'));
const base = process.env.VITE_BASE || baseArg || '/';
await build({
    base,
    build: {
        outDir,
        emptyOutDir: false,
        manifest: true,
        ...(app ? { rollupOptions: { input: {
            main: fileURLToPath(new URL('../index.html', import.meta.url)),
            print: fileURLToPath(new URL('../print/index.html', import.meta.url)),
            preview: fileURLToPath(new URL('../preview/index.html', import.meta.url)),
        } } } : {}),
    },
});
if (app) {
    // Native audio is encrypted separately; Web recordings and plaintext audio are not app resources.
    rmSync(fileURLToPath(new URL('../dist-app/audio/', import.meta.url)), { recursive: true, force: true });
    rmSync(fileURLToPath(new URL('../dist-app/hanzi-writer-data/', import.meta.url)), { recursive: true, force: true });
    rmSync(fileURLToPath(new URL('../dist-app/record/', import.meta.url)), { recursive: true, force: true });
    rmSync(fileURLToPath(new URL('../dist-app/legacy/', import.meta.url)), { recursive: true, force: true });
}
