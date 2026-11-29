import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const projectId = 'gen-lang-client-0278283048';
const args = process.argv.slice(2);
const revoke = args.includes('--revoke');
const uid = args.find((arg) => !arg.startsWith('--'));

if (!uid) {
  console.error('Usage: node set-owner-claim.mjs <FIREBASE_UID> [--revoke]');
  process.exit(1);
}

if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) {
  console.error('Set GOOGLE_APPLICATION_CREDENTIALS to a service-account JSON file stored outside this repository.');
  process.exit(1);
}

initializeApp({
  credential: applicationDefault(),
  projectId
});

const auth = getAuth();
const user = await auth.getUser(uid);
const existingClaims = user.customClaims ?? {};
const nextClaims = { ...existingClaims };

if (revoke) {
  delete nextClaims.owner;
} else {
  nextClaims.owner = true;
}

await auth.setCustomUserClaims(uid, nextClaims);
console.log(revoke
  ? `Owner role revoked for ${uid}. Sign out and sign in again to refresh the token.`
  : `Owner role granted to ${uid}. Sign out and sign in again to refresh the token.`);
