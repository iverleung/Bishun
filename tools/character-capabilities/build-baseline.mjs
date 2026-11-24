#!/usr/bin/env node
import { BASELINE_PATH, buildBaseline, writeBaseline } from './lib.mjs';

const baseline = buildBaseline();
const destination = writeBaseline(baseline);
console.log(`✅ 写入字符能力基线：${destination}`);
console.log(JSON.stringify(baseline.summary, null, 2));
