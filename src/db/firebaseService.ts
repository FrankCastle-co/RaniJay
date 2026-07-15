import { initializeApp, getApps, getApp } from "firebase/app";
import { getFirestore, doc, setDoc, getDocs, collection, terminate, setLogLevel } from "firebase/firestore";

// Silence internal Firestore warnings and errors from spamming the logs/stdout
try {
  setLogLevel("silent");
} catch (e) {
  console.warn("Could not set Firestore log level:", e);
}

const firebaseConfig = {
  apiKey: process.env.FIREBASE_API_KEY,
  authDomain: process.env.FIREBASE_AUTH_DOMAIN,
  projectId: process.env.FIREBASE_PROJECT_ID,
  storageBucket: process.env.FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.FIREBASE_APP_ID,
  measurementId: process.env.FIREBASE_MEASUREMENT_ID
};

export let isFirebaseEnabled = !!(process.env.FIREBASE_PROJECT_ID && process.env.FIREBASE_PROJECT_ID !== "");
export let isFirebaseReady = false;

export function disableFirebaseAtRuntime() {
  if (isFirebaseEnabled) {
    console.warn("⚠️ Firebase Service: Automatically disabling Firestore due to connection/permission errors. Falling back to local in-memory storage.");
    isFirebaseEnabled = false;
    isFirebaseReady = false;
    if (db) {
      terminate(db)
        .then(() => {
          console.log("Firebase Service: Firestore client terminated successfully.");
        })
        .catch((err) => {
          console.error("Firebase Service: Error terminating Firestore client:", err);
        });
    }
  }
}

function handleFirebaseError(error: any) {
  const errMsg = error?.message || String(error);
  console.error("Firebase Service Error:", errMsg);
  if (
    errMsg.includes("permission-denied") || 
    errMsg.includes("PERMISSION_DENIED") || 
    errMsg.includes("Permission denied") ||
    errMsg.includes("Could not reach Cloud Firestore backend") ||
    errMsg.includes("stream") ||
    errMsg.includes("Code: 7")
  ) {
    disableFirebaseAtRuntime();
  }
}

let db: any = null;

if (isFirebaseEnabled) {
  try {
    const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
    db = getFirestore(app);
    console.log("Firebase Service: Firestore initialized successfully.");
  } catch (error) {
    console.error("Firebase Service: Failed to initialize Firebase:", error);
    isFirebaseEnabled = false;
  }
} else {
  console.log("Firebase Service: Running in-memory mode. Set FIREBASE_PROJECT_ID in .env or Secrets to enable Firebase Firestore.");
}

// Interfaces matching types.ts
export interface Ticket {
  id: string;
  number: string;
  name: string;
  phone: string;
  joinedAt: string;
  status: "waiting" | "called" | "completed" | "noshow";
  guichet: string | null;
  alertOffset: number;
  appointmentTime: string | null;
}

export interface Service {
  id: string;
  name: string;
  prefix: string;
  avgWaitTime: number;
  currentNumber: number;
  lastNumber: number;
  activeGuichets: string[];
  queue: Ticket[];
}

export interface Establishment {
  id: string;
  name: string;
  phase: number;
  sector: "Santé" | "Finance" | "Administration" | "Commerces";
  location: string;
  rating: number;
  services: Service[];
  latitude: number;
  longitude: number;
}

// Save or overwrite a single establishment
export async function saveEstablishment(establishment: Establishment): Promise<void> {
  if (!isFirebaseEnabled || !isFirebaseReady || !db) return;
  try {
    const estRef = doc(db, "establishments", establishment.id);
    await setDoc(estRef, establishment);
  } catch (error) {
    handleFirebaseError(error);
  }
}

// Fetch all establishments from Firestore
export async function fetchEstablishmentsFromFirestore(): Promise<Establishment[] | null> {
  if (!isFirebaseEnabled || !isFirebaseReady || !db) return null;
  try {
    const colRef = collection(db, "establishments");
    const snapshot = await getDocs(colRef);
    if (snapshot.empty) {
      return null;
    }
    const list: Establishment[] = [];
    snapshot.forEach((docSnap) => {
      list.push(docSnap.data() as Establishment);
    });
    return list;
  } catch (error) {
    handleFirebaseError(error);
    return null;
  }
}

// Robust verification function to check Firestore availability before activating isFirebaseReady
export async function verifyAndInitializeFirebase(initialData: Establishment[]): Promise<Establishment[] | null> {
  if (!isFirebaseEnabled || !db) return null;
  try {
    console.log("Firebase Service: Verifying Firestore connectivity and permissions...");
    const colRef = collection(db, "establishments");
    const snapshot = await getDocs(colRef);
    
    // If we succeeded, we have read permission and Firestore is active!
    isFirebaseReady = true;
    console.log("Firebase Service: Verification successful. Firestore is now fully activated.");

    // Check if empty, and if so, try to seed initial data
    if (snapshot.empty) {
      console.log("Firebase Service: Database is empty. Seeding initial establishments...");
      for (const est of initialData) {
        if (!isFirebaseEnabled || !isFirebaseReady) break;
        const estRef = doc(db, "establishments", est.id);
        await setDoc(estRef, est);
      }
      console.log("Firebase Service: Seeding complete.");
    } else {
      const list: Establishment[] = [];
      snapshot.forEach((docSnap) => {
        list.push(docSnap.data() as Establishment);
      });
      console.log(`Firebase Service: Loaded ${list.length} establishments successfully.`);
      return list;
    }
  } catch (error) {
    console.warn("Firebase Service: Verification failed (either permissions denied, Firestore is disabled, or offline). Firestore will remain disabled.");
    handleFirebaseError(error);
  }
  return null;
}
