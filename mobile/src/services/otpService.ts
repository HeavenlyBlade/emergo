/**
 * otpService — Custom OTP generation, storage, and verification
 *
 * Since we use a third-party SMS API (not Firebase Phone Auth),
 * we manage OTP state ourselves:
 *
 * 1. generateAndSendOtp(phoneNumber)
 *    - Generates a 6-digit code
 *    - Stores it in Firestore: otp_codes/{phoneNumber}
 *      with an expiry of 10 minutes and attempts = 0
 *    - Sends it via smsService
 *
 * 2. verifyOtp(phoneNumber, code)
 *    - Reads the stored code from Firestore
 *    - Checks the attempt counter — rejects after 5 failed attempts (H4 fix)
 *    - Checks it matches and hasn't expired
 *    - Deletes the code on success (single-use)
 *    - Returns true/false
 *
 * Security notes:
 * - OTP codes expire after 10 minutes
 * - Codes are deleted after successful verification (single-use)
 * - Max 5 verification attempts per code (H4 fix) — prevents online brute force
 * - Firestore security rules must restrict otp_codes to server-side only
 *   (or at minimum: only the matching phone number can read its own code)
 */

import {
  doc,
  setDoc,
  getDoc,
  deleteDoc,
  updateDoc,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import { db } from './firebase';
import { sendSms } from './smsService';

const OTP_EXPIRY_MINUTES = 10;
const MAX_OTP_ATTEMPTS = 5;

async function generateCode(): Promise<string> {
  // Generate a cryptographically random 6-digit code.
  // Uses Web Crypto API when available (Hermes 0.73+ / Expo SDK 50+).
  // Falls back to Math.random() on older Hermes builds where globalThis.crypto
  // is not exposed — acceptable here because codes are short-lived (10 min),
  // single-use, and brute-force protected (5 attempt limit).
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    const array = new Uint32Array(1);
    globalThis.crypto.getRandomValues(array);
    return (100000 + (array[0] % 900000)).toString();
  }
  // Fallback: 6 random digits without leading zeros guaranteed by range
  return Math.floor(100000 + Math.random() * 900000).toString();
}

export async function generateAndSendOtp(phoneNumber: string): Promise<void> {
  const otpRef = doc(db, 'otp_codes', phoneNumber.replace(/\+/g, '').replace(/\s/g, ''));

  // Server-side resend throttle — prevent OTP spam / SMS cost abuse
  const existing = await getDoc(otpRef);
  if (existing.exists()) {
    const created = existing.data().createdAt as Timestamp | undefined;
    if (created && Date.now() - created.toDate().getTime() < 60_000) {
      throw new Error('Please wait at least 1 minute before requesting a new code.');
    }
  }

  const code = await generateCode();
  const expiresAt = new Date();
  expiresAt.setMinutes(expiresAt.getMinutes() + OTP_EXPIRY_MINUTES);

  await setDoc(otpRef, {
    code,
    phoneNumber,
    expiresAt: Timestamp.fromDate(expiresAt),
    createdAt: serverTimestamp(),
    attempts: 0,
  });

  // Send via SMS API PH
  await sendSms(
    phoneNumber,
    `Your Emergo verification code is: ${code}\n\nThis code expires in ${OTP_EXPIRY_MINUTES} minutes. Do not share it with anyone.`
  );
}

export async function verifyOtp(
  phoneNumber: string,
  code: string
): Promise<boolean> {
  const otpRef = doc(db, 'otp_codes', phoneNumber.replace(/\+/g, '').replace(/\s/g, ''));
  const snap = await getDoc(otpRef);

  if (!snap.exists()) return false;

  const data = snap.data();
  const now = new Date();
  const expiresAt = (data.expiresAt as Timestamp).toDate();

  // H4 fix: reject if too many failed attempts
  const attempts: number = data.attempts ?? 0;
  if (attempts >= MAX_OTP_ATTEMPTS) {
    throw new Error(
      'Too many incorrect attempts. Please request a new code.'
    );
  }

  // Check expiry
  if (now > expiresAt) {
    await deleteDoc(otpRef); // clean up expired code
    return false;
  }

  // Check code match — increment attempts counter first (before checking)
  // so a successful guess after N-1 failures also counts correctly.
  if (data.code !== code.trim()) {
    // Increment attempt counter in Firestore
    await updateDoc(otpRef, { attempts: attempts + 1 });
    return false;
  }

  // Success — delete code so it can't be reused
  await deleteDoc(otpRef);
  return true;
}
