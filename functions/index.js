const functions = require("firebase-functions");
const admin = require("firebase-admin");
admin.initializeApp();

const db = admin.firestore();
const { syncAllToSheet } = require('./sheetsSync');
// Comma-separated list, e.g. SUPERADMIN_EMAILS="a@example.com,b@example.com"
const SUPER_ADMINS = (process.env.SUPERADMIN_EMAILS || '')
  .split(',').map(e => e.trim().toLowerCase()).filter(Boolean);

exports.bootstrapSuperAdmin = functions.https.onRequest(async (req, res) => {
  try {
    let count = 0;
    for (const email of SUPER_ADMINS) {
      try {
        const userRecord = await admin.auth().getUserByEmail(email);
        const userRef = db.collection('users').doc(userRecord.uid);
        const doc = await userRef.get();
        
        if (!doc.exists || doc.data().role !== 'superadmin') {
          await userRef.set({
            email: email,
            role: 'superadmin',
            displayName: userRecord.displayName,
            photoURL: userRecord.photoURL
          }, { merge: true });
          count++;
          console.log(`Elevated ${email} to superadmin.`);
        }
      } catch (err) {
        console.log(`Skipped ${email}: ${err.message}`);
      }
    }
    res.status(200).send(`Bootstrap complete. Elevated ${count} users.`);
  } catch (error) {
    console.error("Error bootstrapping admins:", error);
    res.status(500).send("Internal Server Error");
  }
});

exports.onRegistrationUpdated = functions.firestore
  .document('eventRegistration/{schoolId}/members/{memberId}')
  .onWrite(async (change, context) => {
    // Only sync if data actually changed
    await syncAllToSheet(db);
  });
