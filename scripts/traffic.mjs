import { createReadStream, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { createGunzip } from 'node:zlib';

const dir = process.argv[2] || 'private/архивы';
const files = readdirSync(dir).filter(name => /\.access\.log(?:\.\d+)?(?:\.gz)?$/.test(name));
if (!files.length) throw Error('Нет журналов доступа');
const months = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const days = new Map();
let skipped = 0;
for (const name of files) {
  const file = createReadStream(join(dir, name));
  const input = name.endsWith('.gz') ? file.pipe(createGunzip()) : file;
  for await (const line of createInterface({ input, crlfDelay: Infinity })) {
    const match = line.match(/\[(\d\d)\/(\w{3})\/(\d{4}):[^\]]+\] "([^"]*)" (\d{3}) /);
    if (!match || !months.includes(match[2])) {
      skipped++;
      continue;
    }
    const [, day, month, year, request, status] = match;
    const date = [year, String(months.indexOf(month) + 1).padStart(2, '0'), day].join('-');
    const row = days.get(date) ?? { date, lines: 0, cart: 0, http500: 0, cart500: 0 };
    days.set(date, row);
    row.lines++;
    const [method, target] = request.split(' ');
    const query = target?.indexOf('?') ?? -1;
    const cart = method === 'GET' && query >= 0 &&
      new URLSearchParams(target.slice(query + 1)).has('add-to-cart');
    if (cart) row.cart++;
    if (status === '500') {
      row.http500++;
      if (cart) row.cart500++;
    }
  }
}
console.table([...days.values()].sort((a, b) => a.date.localeCompare(b.date)));
if (skipped) console.error('Пропущено строк:', skipped);
