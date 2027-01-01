import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleProvider } from '../firebase';
export const watchAuth = (callback, onError) => onAuthStateChanged(auth, callback, onError);
export const signInGoogle = () => signInWithPopup(auth, googleProvider);
export const signOutUser = () => signOut(auth);
