import 'dotenv/config';
import fs from 'fs';
import path from 'path';
import readline from 'readline/promises';
import { fileURLToPath } from 'url';
import mysql from 'mysql2/promise';

const sqlDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const dbName = process.env.DB_NAME || 'university_clubs_db';
const force = process.argv.includes('--force');

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const user = (await rl.question('MySQL admin user [root]: ')) || 'root';
const password = await rl.question('MySQL admin password: ');
rl.close();

let conn;
try {
  conn = await mysql.createConnection({
    host: process.env.DB_HOSTNAME || '127.0.0.1',
    user,
    password,
    multipleStatements: true,
  });
} catch (e) {
  console.error('Could not connect to MySQL:', e.message);
  process.exit(1);
}

const [rows] = await conn.query(
  'SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = ?',
  [dbName]
);
if (rows[0].n > 0 && !force) {
  console.log(`Database "${dbName}" already has tables. Nothing changed.`);
  console.log('To wipe it and start over, run: npm run setup -- --force');
  process.exit(0);
}

for (const file of ['schema.sql', 'changes.sql', 'seed.sql']) {
  console.log(`Running ${file}...`);
  await conn.query(fs.readFileSync(path.join(sqlDir, file), 'utf8'));
  await conn.query(`USE \`${dbName}\``);
}

await conn.end();
console.log('Done. Now run: npm start');