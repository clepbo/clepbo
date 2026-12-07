// Creates the tables. Run with: DATABASE_URL=... npx tsx scripts/migrate.ts
import { sql, SCHEMA } from "../lib/db.js";

for (const statement of SCHEMA) await sql().query(statement);
console.log("Schema is up to date");
