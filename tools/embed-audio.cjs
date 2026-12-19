const fs = require('fs');
const path = require('path');

const assets = path.join(__dirname, 'dist', 'assets');
const source = path.join(__dirname, 'source-audio');
const names = ['bgm', 'bgm2', 'bgm3', 'hit'];
const parts = [];
for (const name of names) {
  const buf = fs.readFileSync(path.join(source, name + '.mp3'));
  parts.push(name + ':"data:audio/mpeg;base64,' + buf.toString('base64') + '"');
}
const out = path.join(assets, 'audio.js');
fs.writeFileSync(out, 'window.__AUDIO_DATA={' + parts.join(',') + '};\n');
console.log('audio.js bytes:', fs.statSync(out).size);
