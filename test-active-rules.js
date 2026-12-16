import { initializeApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword } from 'firebase/auth';
import { getFirestore, doc, setDoc, deleteDoc } from 'firebase/firestore';
import { readFileSync } from 'fs';

async function testDatabase(app, db, dbName) {
  console.log(`--- Testing write to [${dbName}] database ---`);
  const path = 'developer/reset-test';
  try {
    const docRef = doc(db, 'developer', 'reset-test');
    await setDoc(docRef, { testedAt: new Date().toISOString() });
    console.log(`Write to [${dbName}] successful! ✅`);
    
    await deleteDoc(docRef);
    console.log(`Delete from [${dbName}] successful! ✅`);
    return true;
  } catch (error) {
    console.error(`Operation on [${dbName}] failed! ❌`, error);
    return false;
  }
}

async function main() {
  const config = JSON.parse(readFileSync('./firebase-applet-config.json', 'utf8'));
  console.log('Using config project:', config.projectId);
  console.log('Using config custom database:', config.firestoreDatabaseId);

  const app = initializeApp(config);
  const auth = getAuth(app);

  console.log('Logging in as kau@dev.gg...');
  const credential = await signInWithEmailAndPassword(auth, 'kau@dev.gg', '123456');
  console.log('Logged in successfully! UID:', credential.user.uid);

  // 1. Test custom database
  const dbCustom = getFirestore(app, config.firestoreDatabaseId);
  const customPass = await testDatabase(app, dbCustom, config.firestoreDatabaseId);

  // 2. Test (default) database
  const dbDefault = getFirestore(app);
  const defaultPass = await testDatabase(app, dbDefault, '(default)');

  console.log('\nSummary:');
  console.log(`Custom DB [${config.firestoreDatabaseId}]: ${customPass ? 'PASS' : 'FAIL'}`);
  console.log(`Default DB [(default)]: ${defaultPass ? 'PASS' : 'FAIL'}`);
}

main().catch(console.error);
