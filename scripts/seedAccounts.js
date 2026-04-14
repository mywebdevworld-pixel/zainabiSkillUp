/**
 * FIREBASE ACCOUNT SEEDER
 * ========================
 * Run this ONCE after setting up Firebase to create:
 *   1. The admin account
 *   2. All 50 maktab accounts
 *
 * HOW TO USE:
 *   node scripts/seedAccounts.js
 *
 * Requires firebase-admin. Install with:
 *   npm install firebase-admin --save-dev
 *
 * You also need a serviceAccountKey.json from Firebase Console:
 *   Project Settings → Service Accounts → Generate new private key
 *   Save it as scripts/serviceAccountKey.json
 */

const admin = require('firebase-admin');
const serviceAccount = require('./serviceAccountKey.json');

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

const auth = admin.auth();
const db   = admin.firestore();

const ADMIN_PASSWORD            = 'Admin@Maktab2024';
const DEFAULT_DARASGAH_PASSWORD = 'Maktab@123';

async function createUser(email, password, displayName, role, username, name) {
  try {
    const userRecord = await auth.createUser({
      email,
      password,
      displayName,
    });

    await db.collection('users').doc(userRecord.uid).set({
      uid:      userRecord.uid,
      username,
      email,
      name,
      role,
      createdAt: new Date().toISOString(),
    });

    console.log(`✅ Created: ${email}`);
    return userRecord;
  } catch (err) {
    if (err.code === 'auth/email-already-exists') {
      console.log(`⏭️  Already exists: ${email}`);
    } else {
      console.error(`❌ Failed: ${email} →`, err.message);
    }
  }
}

async function seed() {
  console.log('\n🚀 Starting account seeder...\n');

  // Admin account
  await createUser(
    'admin@maktab.app',
    ADMIN_PASSWORD,
    'Admin',
    'admin',
    'admin',
    'Admin'
  );

  // 50 Maktab accounts
  for (let i = 1; i <= 50; i++) {
    const num      = String(i).padStart(2, '0');
    const username = `maktab${num}`;
    const email    = `${username}@maktab.app`;
    const name     = `Maktab ${i}`;
    await createUser(email, DEFAULT_DARASGAH_PASSWORD, name, 'maktab', username, name);
  }

  console.log('\n🎉 All accounts created!\n');
  console.log('Admin credentials:');
  console.log('  Username: admin');
  console.log(`  Password: ${ADMIN_PASSWORD}`);
  console.log('\nMaktab credentials:');
  console.log('  Username: maktab01 … maktab50');
  console.log(`  Password: ${DEFAULT_DARASGAH_PASSWORD}`);
  process.exit(0);
}

seed();
