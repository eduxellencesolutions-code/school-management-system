const s = require('fs').readFileSync('src/types/database.ts', 'utf8');
const p = s.indexOf('  public: {');
const start = s.indexOf('Tables: {', p);
const end = s.indexOf('Views: {', start);
const names = [...s.slice(start, end).matchAll(/^ {6}([a-z0-9_]+): \{\r?$/gm)].map(m => m[1]);
console.log(`select t as missing from unnest(array[${names.map(n => `'${n}'`).join(',')}]) t
where t not in (select table_name from information_schema.tables where table_schema = 'public')
order by 1;`);