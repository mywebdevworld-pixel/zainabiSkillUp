import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, ScrollView, ActivityIndicator,
  Alert, StatusBar,
} from 'react-native';
import { useAuth } from '../context/AuthContext';
import { COLORS, RADIUS, SHADOW } from '../config/theme';

export default function LoginScreen({ navigation }) {
  const { login, isAdmin } = useAuth();

  const [username,  setUsername]  = useState('');
  const [password,  setPassword]  = useState('');
  const [loading,   setLoading]   = useState(false);
  const [showPass,  setShowPass]  = useState(false);

  const handleLogin = async () => {
    if (!username.trim() || !password.trim()) {
      Alert.alert('Missing Fields', 'Please enter username and password.');
      return;
    }
    setLoading(true);
    try {
      await login(username.trim(), password.trim());
      // Navigation handled by AppNavigator (auth state change)
    } catch (err) {
      let msg = 'Login failed. Please try again.';
      if (err.code === 'auth/user-not-found' || err.code === 'auth/wrong-password'
          || err.code === 'auth/invalid-credential') {
        msg = 'Invalid username or password.';
      } else if (err.code === 'auth/too-many-requests') {
        msg = 'Too many attempts. Try again later.';
      }
      Alert.alert('Login Error', msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <StatusBar backgroundColor={COLORS.primary} barStyle="light-content" />
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">

        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.logo}>🕌</Text>
          <Text style={styles.title}>Maktab Login</Text>
          <Text style={styles.subtitle}>Enter your credentials to access your dashboard</Text>
        </View>

        {/* Card */}
        <View style={styles.card}>
          <Text style={styles.inputLabel}>Username</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. maktab01 or admin"
            placeholderTextColor={COLORS.gray}
            value={username}
            onChangeText={setUsername}
            autoCapitalize="none"
            autoCorrect={false}
          />

          <Text style={styles.inputLabel}>Password</Text>
          <View style={styles.passRow}>
            <TextInput
              style={[styles.input, { flex: 1, marginBottom: 0 }]}
              placeholder="Enter password"
              placeholderTextColor={COLORS.gray}
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPass}
              autoCapitalize="none"
            />
            <TouchableOpacity style={styles.eyeBtn} onPress={() => setShowPass(p => !p)}>
              <Text style={styles.eyeIcon}>{showPass ? '🙈' : '👁️'}</Text>
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={[styles.loginBtn, loading && { opacity: 0.7 }]}
            onPress={handleLogin}
            disabled={loading}
            activeOpacity={0.85}
          >
            {loading
              ? <ActivityIndicator color={COLORS.primary} />
              : <Text style={styles.loginBtnText}>Login →</Text>
            }
          </TouchableOpacity>

          <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
            <Text style={styles.backBtnText}>← Back to Home</Text>
          </TouchableOpacity>
        </View>

        {/* Credentials hint box */}
        <View style={styles.hintBox}>
          <Text style={styles.hintTitle}>📌 Default Credentials</Text>
          <Text style={styles.hintText}>Maktab 1 → username: <Text style={styles.hintBold}>maktab01</Text></Text>
          <Text style={styles.hintText}>Maktab 50 → username: <Text style={styles.hintBold}>maktab50</Text></Text>
          <Text style={styles.hintText}>Default password: <Text style={styles.hintBold}>Maktab@123</Text></Text>
          <Text style={[styles.hintText, { marginTop: 4, color: COLORS.danger }]}>
            ⚠️ Change passwords after first login
          </Text>
        </View>

      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scroll:   { flexGrow: 1, backgroundColor: COLORS.offWhite, paddingBottom: 40 },

  header: {
    backgroundColor: COLORS.primary,
    paddingVertical: 40, paddingHorizontal: 24, alignItems: 'center',
  },
  logo:     { fontSize: 52, marginBottom: 10 },
  title:    { fontSize: 26, fontWeight: 'bold', color: COLORS.accent },
  subtitle: { fontSize: 13, color: '#A5D6A7', marginTop: 6, textAlign: 'center' },

  card: {
    backgroundColor: COLORS.card, marginHorizontal: 20,
    marginTop: -20, borderRadius: RADIUS.lg,
    padding: 24, ...SHADOW,
  },

  inputLabel:  { fontSize: 13, fontWeight: '700', color: COLORS.darkGray, marginBottom: 6, marginTop: 14 },
  input: {
    backgroundColor: COLORS.offWhite, borderRadius: RADIUS.sm,
    borderWidth: 1.5, borderColor: COLORS.lightGray,
    paddingHorizontal: 14, paddingVertical: 12,
    fontSize: 15, color: COLORS.text, marginBottom: 4,
  },
  passRow:     { flexDirection: 'row', alignItems: 'center', marginBottom: 4 },
  eyeBtn:      { paddingHorizontal: 12, paddingVertical: 12 },
  eyeIcon:     { fontSize: 18 },

  loginBtn: {
    backgroundColor: COLORS.accent, borderRadius: RADIUS.lg,
    paddingVertical: 15, alignItems: 'center',
    marginTop: 22, ...SHADOW,
  },
  loginBtnText: { fontSize: 16, fontWeight: 'bold', color: COLORS.primary },

  backBtn:     { alignItems: 'center', marginTop: 16 },
  backBtnText: { fontSize: 14, color: COLORS.primary, fontWeight: '600' },

  hintBox: {
    marginHorizontal: 20, marginTop: 24,
    backgroundColor: '#FFF9C4', borderRadius: RADIUS.md,
    padding: 16, borderLeftWidth: 4, borderLeftColor: COLORS.accentDark,
  },
  hintTitle: { fontSize: 13, fontWeight: 'bold', color: COLORS.accentDark, marginBottom: 8 },
  hintText:  { fontSize: 12, color: COLORS.darkGray, marginBottom: 3 },
  hintBold:  { fontWeight: 'bold' },
});
