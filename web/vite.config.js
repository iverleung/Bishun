import { defineConfig } from 'vite';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';

import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function getDirHash(dir) {
    // ... 原有逻辑保持不变 ...
    const files = fs.readdirSync(dir, { recursive: true });
    const hash = crypto.createHash('sha256');

    files.forEach(file => {
        const fullPath = path.join(dir, file);
        if (fs.statSync(fullPath).isFile()) {
            const content = fs.readFileSync(fullPath);
            hash.update(file);
            hash.update(content);
        }
    });

    return hash.digest('hex').substring(0, 8);
}

export default defineConfig(() => {
    const srcHash = getDirHash(path.resolve(__dirname, 'src'));
    const buildTime = new Date().toLocaleString('zh-CN', { timeZoneName: 'short' });
    const buildInfo = `${srcHash} (${buildTime})`;
    // Compiled out of Web/App bundles independently; App builds default it off in tools/build.mjs.
    const readingAudio = process.env.VITE_APP_READING_AUDIO !== '0';
    const savedLibrary = process.env.VITE_APP_SAVED_LIBRARY !== '0';

    return {
        // src 直接 import ../data/resources 与 ../docs，dev server 只允许 web/ 会 403。
        server: {
            fs: {
                allow: [__dirname, path.resolve(__dirname, '..')]
            }
        },
        build: {
            rollupOptions: {
                input: {
                    main: path.resolve(__dirname, 'index.html'),
                    print: path.resolve(__dirname, 'print/index.html'),
                    preview: path.resolve(__dirname, 'preview/index.html'),
                    legacy: path.resolve(__dirname, 'legacy/index.html'),
                    record: path.resolve(__dirname, 'record/index.html')
                }
            }
        },
        define: {
            __BUILD_INFO__: JSON.stringify(buildInfo),
            __READING_AUDIO__: JSON.stringify(readingAudio),
            __SAVED_LIBRARY__: JSON.stringify(savedLibrary)
        }
    };
});
