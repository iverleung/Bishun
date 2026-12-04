import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url)); // web/tools

/** web/ —— Vite 工程根，public、dist、dist-app 都在这里。 */
export const WEB = path.resolve(here, '..');
/** 仓库根 —— data、docs、capacitor 都在这里。 */
export const ROOT = path.resolve(WEB, '..');
/** 字符数据、音频源与教材源。 */
export const DATA = path.join(ROOT, 'data');
/** 笔顺参考数据（阶段 A 仍在 data/refs）。 */
export const REFS = path.join(DATA, 'refs');
/** 文档与一次性脚本的输入。 */
export const DOCS = path.join(ROOT, 'docs');
/** 原生壳：ios/ 与 android/ 及其 Capacitor 配置。 */
export const CAPACITOR = path.join(ROOT, 'capacitor');
