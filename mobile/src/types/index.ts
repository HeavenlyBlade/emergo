/**
 * Shared TypeScript types for Emergo
 * These mirror the Firestore data model exactly — keep in sync with dashboard/src/types/
 */

import { Timestamp, GeoPoint } from 'firebase/firestore';

// ─── User roles ───────────────────────────────────────────────────────────────

export type UserRole = 'resident' | 'official' | 'admin' | 'responder' | 'tanod';

// ─── Firestore document shapes ────────────────────────────────────────────────

export interface ResponderOnTheWay {
  uid: string;
  displayName: string;
  latitude: number;
  longitude: number;
  respondedAt?: Timestamp | string;
}

/**
 * users/{uid}
 * Created on first phone number login.
 * role defaults to 'resident' — officials/tanods are set manually by admin.
 */
export interface UserDocument {
  uid: string;
  role: UserRole;
  displayName: string;
  phoneNumber: string;       // from Firebase Auth, stored on first login
  createdAt: Timestamp;
  expoPushToken?: string;    // stored on login for officials/tanods; used for fan-out
  username?: string;         // dashboard login (officials/tanods only)
  passwordHash?: string;     // PBKDF2-SHA256 hex
  passwordSalt?: string;     // 16-byte hex salt
  firstName?: string;
  lastName?: string;
}

/**
 * incidents/{id}
 * Created when a resident submits an emergency alert.
 * Status lifecycle: unverified → verified → resolved
 */
export type IncidentStatus = 'unverified' | 'verified' | 'resolved';

export interface IncidentDocument {
  id: string;
  status: IncidentStatus;
  reportedAt: Timestamp;
  reportedBy: string;         // uid of the resident who submitted
  location: GeoPoint;
  description?: string;
  severity?: 'light' | 'moderate' | 'extreme';
  verifiedBy?: string;        // uid of the official who verified — only role == 'official'
  verifiedAt?: Timestamp;
  resolvedBy?: string;        // uid of the official who resolved
  resolvedAt?: Timestamp;
  photoBase64?: string;
  adminMessage?: string;
  adminMessageSentAt?: Timestamp;
  respondersOnTheWay?: ResponderOnTheWay[];
}

export interface ResponderLocation {
  uid: string;
  displayName: string;
  role?: string;
  latitude: number;
  longitude: number;
  isVisible: boolean;
  status?: 'available' | 'on_the_way';
  activeIncidentId?: string | null;
  lastSeen?: Timestamp;
}

// ─── Navigation param types ───────────────────────────────────────────────────

/**
 * Auth stack — shown when user is not logged in
 */
export type AuthStackParamList = {
  PhoneEntry: undefined;
  OtpVerify: { phoneNumber: string; mode: 'register' | 'reset' };
  DisplayNameSetup: { mode?: 'register' | 'reset' } | undefined;
};

/**
 * App stack — shown when user is logged in
 * Will grow as modules are built
 */
export type AppStackParamList = {
  Home: undefined;
  Alert: undefined;
  ResponderLocations: undefined;
  Official: undefined;
  Tanod: undefined;
  Responder: undefined;
};
