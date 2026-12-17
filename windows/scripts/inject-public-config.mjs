// Build-time injection of PUBLIC Firebase/OAuth configuration into the packaged app.
// These values are public application configuration (not client secrets).
// No value is ever printed. The output file lives in ignored windows/dist/.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const DEFAULT_DATABASE_ID = 'ai-studio-android-sra-0948eeb3-9b5b-4546-903e-674d8a8de041';

function pick(...names) {
  for (const name of names) {
    const value = process.env[name]?.trim();
    if (value) return value;
  }
  return '';
}

const config = {
  apiKey: pick('SORA_FIREBASE_API_KEY', 'VITE_FIREBASE_API_KEY'),
  projectId: pick('SORA_FIREBASE_PROJECT_ID', 'VITE_FIREBASE_PROJECT_ID'),
  databaseId:
    pick('SORA_FIREBASE_DATABASE_ID', 'VITE_FIREBASE_DATABASE_ID') || DEFAULT_DATABASE_ID,
  googleClientId: pick(
    'SORA_GOOGLE_DESKTOP_CLIENT_ID',
    'SORA_FIREBASE_GOOGLE_CLIENT_ID',
    'VITE_FIREBASE_GOOGLE_CLIENT_ID'
  )
};

const missing = ['apiKey', 'projectId', 'googleClientId'].filter((key) => !config[key]);
if (missing.length > 0) {
  console.error(`Cannot package: missing public configuration for ${missing.join(', ')}.`);
  process.exit(1);
}

const target = join(process.cwd(), 'dist', 'main', 'publicConfig.json');
mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, `${JSON.stringify(config, null, 2)}\n`, 'utf8');
console.log('Injected public Firebase/OAuth configuration into packaged dist (values not printed).');
