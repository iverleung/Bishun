import fs from 'node:fs';
import path from 'node:path';

export function appReadingsEnabled() {
  return process.env.VITE_APP_READING_AUDIO === '1';
}

export function loadNativeAudioItems(root, { readings = appReadingsEnabled() } = {}) {
  const reading = JSON.parse(fs.readFileSync(path.join(root, '../data/resources/reading-audio-v2-catalog.json'), 'utf8'));
  const stroke = JSON.parse(fs.readFileSync(path.join(root, '../data/resources/stroke-audio-v2-catalog.json'), 'utf8'));
  const items = [...(readings ? reading.items : []), ...stroke.items];
  if (new Set(items.map(item => item.id)).size !== items.length) throw new Error('Duplicate native audio IDs');
  return { items, readings };
}
