import { collection, addDoc } from 'firebase/firestore';
import { db } from './firebase';

export const logFootprint = async (user: any, action: string, details: string, type: 'page_view' | 'action' | 'admin' = 'action') => {
  if (!user) return;
  try {
    await addDoc(collection(db, 'footprints'), {
      userId: user.uid,
      userEmail: user.email,
      userName: user.displayName || 'Unknown',
      action,
      details,
      type,
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    console.error("Footprint logging failed:", err);
  }
};
