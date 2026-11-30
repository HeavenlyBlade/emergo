/**
 * DisplayNameSetupScreen
 *
 * Handles both:
 *   - mode === 'register' (default): Last Name, First Name, Username, Password,
 *                                    Confirm Password after registration OTP
 *   - mode === 'reset': Set a new Password after "Forgot password?" SMS OTP
 */

import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import type { RouteProp } from '@react-navigation/native';
import {
  getStoredSession,
  saveProfileAndPassword,
  resetPassword,
} from '../services/authService';
import { AuthStackParamList } from '../types';

type Props = {
  route: RouteProp<AuthStackParamList, 'DisplayNameSetup'>;
  onAuthSuccess: () => void;
};

// ─── Password rule helpers ────────────────────────────────────────────────────

interface PasswordRule {
  label: string;
  test: (pw: string) => boolean;
}

const PASSWORD_RULES: PasswordRule[] = [
  { label: 'At least 8 characters',       test: (pw) => pw.length >= 8 },
  { label: 'One uppercase letter (A–Z)',   test: (pw) => /[A-Z]/.test(pw) },
  { label: 'One lowercase letter (a–z)',   test: (pw) => /[a-z]/.test(pw) },
  { label: 'One number (0–9)',             test: (pw) => /[0-9]/.test(pw) },
  { label: 'One special character (!@#$…)',test: (pw) => /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?]/.test(pw) },
];

function passwordMeetsAll(pw: string): boolean {
  return PASSWORD_RULES.every((r) => r.test(pw));
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function DisplayNameSetupScreen({ route, onAuthSuccess }: Props) {
  const mode = route.params?.mode ?? 'register';
  const isReset = mode === 'reset';

  // Register-only fields
  const [lastName, setLastName]   = useState('');
  const [firstName, setFirstName] = useState('');
  const [username, setUsername]   = useState('');

  // Shared fields
  const [password, setPassword]               = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading]                 = useState(false);

  const handleSave = async () => {
    if (!isReset) {
      if (lastName.trim().length < 1) {
        Alert.alert('Last name required', 'Please enter your last name.');
        return;
      }
      if (firstName.trim().length < 1) {
        Alert.alert('First name required', 'Please enter your first name.');
        return;
      }
      const usernameRe = /^[a-zA-Z0-9_]{3,20}$/;
      if (!usernameRe.test(username.trim())) {
        Alert.alert(
          'Invalid username',
          'Username must be 3–20 characters and contain only letters, numbers, or underscores.'
        );
        return;
      }
    }

    if (!passwordMeetsAll(password)) {
      Alert.alert('Password too weak', 'Please satisfy all password requirements listed below the field.');
      return;
    }

    if (password !== confirmPassword) {
      Alert.alert('Passwords do not match', 'Please re-enter the same password.');
      return;
    }

    setLoading(true);
    try {
      const uid = await getStoredSession();
      if (!uid) throw new Error('No session found. Please log in again.');

      if (isReset) {
        await resetPassword(uid, password);
        Alert.alert('Password Updated', 'You can now use your new password to log in.');
      } else {
        await saveProfileAndPassword(uid, lastName.trim(), firstName.trim(), username.trim(), password);
      }
      onAuthSuccess();
    } catch (error: any) {
      const isNetwork =
        error?.code === 'auth/network-request-failed' ||
        error?.message?.includes('network');
      Alert.alert(
        isNetwork ? 'No Internet Connection' : 'Could not save',
        isNetwork
          ? 'Please check your internet connection and try again.'
          : (error?.message ?? 'Please try again.')
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.title}>
          {isReset ? 'Reset your password' : 'Complete your profile'}
        </Text>
        <Text style={styles.subtitle}>
          {isReset
            ? 'Enter a new password for your Emergo account.'
            : 'Create your profile and set a password for future logins.'}
        </Text>

        {/* ── Register-only fields ── */}
        {!isReset && (
          <>
            <View style={styles.fieldWrapper}>
              <Text style={styles.label}>Last Name *</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. dela Cruz"
                placeholderTextColor="#aaa"
                value={lastName}
                onChangeText={setLastName}
                autoCapitalize="words"
                autoFocus
                returnKeyType="next"
              />
            </View>

            <View style={styles.fieldWrapper}>
              <Text style={styles.label}>First Name *</Text>
              <TextInput
                style={styles.input}
                placeholder="e.g. Juan"
                placeholderTextColor="#aaa"
                value={firstName}
                onChangeText={setFirstName}
                autoCapitalize="words"
                returnKeyType="next"
              />
            </View>

            <View style={styles.fieldWrapper}>
              <Text style={styles.label}>Username *</Text>
              <TextInput
                style={styles.input}
                placeholder="3–20 chars, letters/numbers/underscore"
                placeholderTextColor="#aaa"
                value={username}
                onChangeText={(t) => setUsername(t.replace(/[^a-zA-Z0-9_]/g, ''))}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="next"
              />
            </View>
          </>
        )}

        {/* ── Password ── */}
        <View style={styles.fieldWrapper}>
          <Text style={styles.label}>Password *</Text>
          <TextInput
            style={styles.input}
            placeholder="Enter password"
            placeholderTextColor="#aaa"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
            autoFocus={isReset}
            returnKeyType="next"
          />
          {/* Complexity indicator */}
          <View style={styles.rulesContainer}>
            {PASSWORD_RULES.map((rule) => {
              const met = rule.test(password);
              return (
                <View key={rule.label} style={styles.ruleRow}>
                  <Text style={[styles.ruleDot, met ? styles.ruleDotMet : styles.ruleDotUnmet]}>
                    {met ? '✓' : '●'}
                  </Text>
                  <Text style={[styles.ruleText, met ? styles.ruleTextMet : styles.ruleTextUnmet]}>
                    {rule.label}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>

        {/* ── Confirm Password ── */}
        <View style={styles.fieldWrapper}>
          <Text style={styles.label}>Confirm Password *</Text>
          <TextInput
            style={styles.input}
            placeholder="Re-enter password"
            placeholderTextColor="#aaa"
            secureTextEntry
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            contextMenuHidden
            selectTextOnFocus={false}
            returnKeyType="done"
            onSubmitEditing={handleSave}
          />
        </View>

        <TouchableOpacity
          style={[styles.button, loading && styles.buttonDisabled]}
          onPress={handleSave}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>
              {isReset ? 'Save New Password' : 'Continue'}
            </Text>
          )}
        </TouchableOpacity>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: '#fff' },
  container: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    paddingVertical: 40,
    gap: 14,
  },
  title: { fontSize: 26, fontWeight: '700', color: '#111', marginBottom: 4 },
  subtitle: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 6,
  },
  fieldWrapper: { width: '100%', gap: 4 },
  label: { fontSize: 13, fontWeight: '600', color: '#333' },
  input: {
    width: '100%',
    height: 54,
    borderWidth: 1.5,
    borderColor: '#ddd',
    borderRadius: 12,
    paddingHorizontal: 16,
    fontSize: 16,
    color: '#111',
  },
  rulesContainer: { marginTop: 6, gap: 3 },
  ruleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  ruleDot: { fontSize: 12, width: 14, textAlign: 'center' },
  ruleDotMet: { color: '#388E3C' },
  ruleDotUnmet: { color: '#aaa' },
  ruleText: { fontSize: 12 },
  ruleTextMet: { color: '#388E3C' },
  ruleTextUnmet: { color: '#888' },
  button: {
    backgroundColor: '#D32F2F',
    width: '100%',
    height: 54,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  buttonDisabled: { opacity: 0.6 },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
