/**
 * Firebase implementation of `AuthService`.
 *
 * This is the only frontend module that imports `firebase/auth` (the app
 * configuration in `firebase.js` excepted). Everything it returns is an
 * `AuthUser`; errors are described here, never leaking SDK objects upwards.
 */
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged as firebaseOnAuthStateChanged,
  sendEmailVerification as firebaseSendEmailVerification,
  sendPasswordResetEmail as firebaseSendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
} from "firebase/auth";

import { AuthService } from "./AuthService";
import { AuthUser } from "./AuthUser";
import { auth } from "./firebase";

const ERROR_MESSAGES = {
  "auth/email-already-in-use":
    'This email is already registered. Please log in or use "Login with Google".',
  "auth/invalid-email": "Invalid email address. Please check and try again.",
  "auth/operation-not-allowed": "This sign-in method is not enabled. Please contact support.",
  "auth/weak-password": "Password is too weak. Please use at least 6 characters.",
  "auth/user-disabled": "This account has been disabled. Please contact support.",
  "auth/user-not-found": "No account found with this email. Please sign up first.",
  "auth/wrong-password":
    'Incorrect password. If you created this account with Google, please use "Login with Google" or reset your password.',
  "auth/invalid-credential": "Invalid email or password. Please check your credentials.",
  "auth/too-many-requests": "Too many failed attempts. Please try again later.",
  "auth/network-request-failed": "Network error. Please check your connection and try again.",
};

export function toAuthUser(firebaseUser) {
  if (!firebaseUser) return null;
  return new AuthUser({
    uid: firebaseUser.uid,
    email: firebaseUser.email,
    emailVerified: firebaseUser.emailVerified,
    displayName: firebaseUser.displayName,
    photoURL: firebaseUser.photoURL,
  });
}

export class FirebaseAuthService extends AuthService {
  onAuthStateChanged(callback) {
    return firebaseOnAuthStateChanged(auth, (firebaseUser) => {
      callback(toAuthUser(firebaseUser));
    });
  }

  getCurrentUser() {
    return toAuthUser(auth.currentUser);
  }

  async getIdToken(forceRefresh = false) {
    const user = auth.currentUser;
    if (!user) return null;
    try {
      return await user.getIdToken(forceRefresh);
    } catch (error) {
      console.error("Error getting the Firebase token:", error);
      return null;
    }
  }

  async signUp(email, password) {
    const credential = await createUserWithEmailAndPassword(auth, email, password);
    await firebaseSendEmailVerification(credential.user);
    return { user: toAuthUser(credential.user) };
  }

  async signIn(email, password) {
    const credential = await signInWithEmailAndPassword(auth, email, password);
    return { user: toAuthUser(credential.user) };
  }

  async signInWithGoogle() {
    const credential = await signInWithPopup(auth, new GoogleAuthProvider());
    return { user: toAuthUser(credential.user) };
  }

  async signOut() {
    await firebaseSignOut(auth);
  }

  async sendPasswordResetEmail(email) {
    await firebaseSendPasswordResetEmail(auth, email);
  }

  async sendEmailVerification() {
    const user = auth.currentUser;
    if (!user) {
      throw new Error("You must be signed in to verify your email.");
    }
    await firebaseSendEmailVerification(user);
  }

  async reloadUser() {
    const user = auth.currentUser;
    if (!user) return null;
    const wasVerified = user.emailVerified;
    await user.reload();
    // The ID token carries `email_verified`, and the backend checks that claim: without a new
    // token it would keep refusing a newly verified user until the old one expires.
    if (!wasVerified && user.emailVerified) await this.getIdToken(true);
    return toAuthUser(auth.currentUser);
  }

  describeError(error) {
    if (error?.code && ERROR_MESSAGES[error.code]) return ERROR_MESSAGES[error.code];
    return error?.message || "Authentication failed. Please try again.";
  }
}
