import { execSync } from 'node:child_process';

/** Applies pending migrations to the dedicated test database (non-destructive). Suites truncate tables themselves. */
export default function setup() {
  const url = process.env.TEST_DATABASE_URL ?? 'postgresql://drinkware:drinkware_dev@localhost:5432/drinkware_test?schema=public';
  if (!/test/.test(new URL(url).pathname)) throw new Error('Refusing to use a database whose name does not contain "test".');
  execSync('npx prisma migrate deploy', { env: { ...process.env, DATABASE_URL: url }, stdio: 'pipe' });
}
