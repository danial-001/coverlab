import fs from 'node:fs';
export function edit(p, pairs) {
  let s = fs.readFileSync(p, 'utf8');
  const crlf = s.includes('\r\n');
  s = s.replace(/\r\n/g, '\n');
  for (const [a, b, all] of pairs) {
    if (!s.includes(a)) throw new Error(p + ' missing: ' + a.slice(0, 80));
    s = all ? s.split(a).join(b) : s.replace(a, () => b);
  }
  fs.writeFileSync(p, crlf ? s.replace(/\n/g, '\r\n') : s);
}
