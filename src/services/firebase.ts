import { initializeApp } from 'firebase/app'
import { connectAuthEmulator, getAuth, GoogleAuthProvider } from 'firebase/auth'

const app = initializeApp({
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
})

export const auth = getAuth(app)

const emulatorUrl = import.meta.env.VITE_FIREBASE_AUTH_EMULATOR_URL
if (emulatorUrl) connectAuthEmulator(auth, emulatorUrl, { disableWarnings: true })

export const googleProvider = new GoogleAuthProvider()
googleProvider.setCustomParameters({ hd: 'radhark.tech', prompt: 'select_account' })
