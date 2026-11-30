const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const serverRoot = path.resolve(__dirname, '..');
const prismaCli = path.join(serverRoot, 'node_modules', 'prisma', 'build', 'index.js');

function generate(schema, extraEnv, outputMarker) {
  if (!process.env.VERCEL && fs.existsSync(outputMarker)) return;

  const result = spawnSync(process.execPath, [prismaCli, 'generate', '--schema', schema], {
    cwd: serverRoot,
    stdio: 'inherit',
    env: {
      ...process.env,
      ...extraEnv,
    },
  });

  if (result.error) throw result.error;
  if (result.status) process.exit(result.status);
}

const mysqlUrl = (process.env.DATABASE_URL || '').startsWith('mysql:')
  ? process.env.DATABASE_URL
  : 'mysql://build:build@127.0.0.1:3306/build';
const postgresUrl = 'postgresql://build:build@127.0.0.1:5432/build?schema=public';

generate(
  'prisma/schema.prisma',
  { DATABASE_URL: mysqlUrl },
  path.join(serverRoot, 'generated-prisma', 'index.js'),
);

generate(
  'prisma/schema.postgres.prisma',
  {
    SUPABASE_DATABASE_URL: postgresUrl,
    SUPABASE_DIRECT_URL: postgresUrl,
  },
  path.join(serverRoot, 'generated-prisma-postgres', 'index.js'),
);
