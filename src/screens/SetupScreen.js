import React, { useState } from 'react';
import {
  View, Text, TouchableOpacity, StyleSheet,
  ScrollView, ActivityIndicator, Alert,
} from 'react-native';
import { createUserWithEmailAndPassword } from 'firebase/auth';
import { doc, setDoc, getDoc } from 'firebase/firestore';
import { auth, db } from '../config/firebase';
import { ADMIN_EMAIL, ADMIN_PASSWORD, DARASGAH_LIST } from '../context/AuthContext';
import { COLORS, RADIUS, SHADOW } from '../config/theme';

export default function SetupScreen({ navigation }) {
  const [logs,     setLogs]     = useState([]);
  const [running,  setRunning]  = useState(false);
  const [done,     setDone]     = useState(false);
  const [created,  setCreated]  = useState(0);
  const [skipped,  setSkipped]  = useState(0);
  const [errors,   setErrors]   = useState(0);

  const addLog = (msg) => setLogs(prev => [msg, ...prev]);

  const createOne = async (email, password, username, name, role) => {
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      await setDoc(doc(db, 'users', cred.user.uid), {
        uid: cred.user.uid,
        username,
        email,
        name,
        role,
        createdAt: new Date().toISOString(),
      });
      addLog(`✅ Created: ${username}`);
      setCreated(c => c + 1);
    } catch (err) {
      if (err.code === 'auth/email-already-in-use') {
        addLog(`⏭️  Already exists: ${username}`);
        setSkipped(s => s + 1);
      } else {
        addLog(`❌ Failed: ${username} — ${err.message}`);
        setErrors(e => e + 1);
      }
    }
  };

  const runSetup = async () => {
    Alert.alert(
      'Create All Accounts',
      'This will create 1 admin + 50 maktab accounts in Firebase.\n\nRun this ONLY ONCE.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Create Accounts', onPress: async () => {
            setRunning(true);
            setLogs([]);
            setCreated(0); setSkipped(0); setErrors(0);

            // Create admin first
            addLog('── Creating admin account ──');
            await createOne(ADMIN_EMAIL, ADMIN_PASSWORD, 'admin', 'Admin', 'admin');

            // Create all 50 makatib
            addLog('── Creating maktab accounts ──');
            for (const d of DARASGAH_LIST) {
              await createOne(d.email, d.password, d.username, d.name, 'maktab');
              // Small delay to avoid rate limiting
              await new Promise(r => setTimeout(r, 300));
            }

            addLog('');
            addLog('🎉 Setup complete!');
            setRunning(false);
            setDone(true);
          },
        },
      ]
    );
  };

  return (
    <View style={styles.root}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>⚙️ First-Time Setup</Text>
        <Text style={styles.headerSub}>Create all user accounts in Firebase</Text>
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>

        {/* Info Box */}
        {!done && !running && (
          <View style={styles.infoBox}>
            <Text style={styles.infoTitle}>What this does:</Text>
            <Text style={styles.infoItem}>• Creates 1 Admin account</Text>
            <Text style={styles.infoItem}>• Creates 50 Maktab accounts</Text>
            <Text style={styles.infoItem}>• Stores all profiles in Firestore</Text>
            <Text style={[styles.infoItem, { marginTop: 8, color: COLORS.danger }]}>
              ⚠️ Run this ONLY ONCE. Already-existing accounts will be skipped automatically.
            </Text>
          </View>
        )}

        {/* Credentials Preview */}
        {!done && !running && (
          <View style={styles.credBox}>
            <Text style={styles.credTitle}>📋 Accounts to be created:</Text>
            <View style={styles.credRow}>
              <Text style={styles.credLabel}>Admin</Text>
              <Text style={styles.credValue}>username: admin</Text>
              <Text style={styles.credPass}>pass: Admin@Maktab2024</Text>
            </View>
            <View style={styles.credDivider} />
            <View style={styles.credRow}>
              <Text style={styles.credLabel}>50 Makatib</Text>
              <Text style={styles.credValue}>maktab01 … maktab50</Text>
              <Text style={styles.credPass}>pass: Maktab@123</Text>
            </View>
          </View>
        )}

        {/* Progress stats */}
        {(running || done) && (
          <View style={styles.statsRow}>
            <View style={[styles.statBox, { borderColor: COLORS.success }]}>
              <Text style={[styles.statNum, { color: COLORS.success }]}>{created}</Text>
              <Text style={styles.statLabel}>Created</Text>
            </View>
            <View style={[styles.statBox, { borderColor: COLORS.accentDark }]}>
              <Text style={[styles.statNum, { color: COLORS.accentDark }]}>{skipped}</Text>
              <Text style={styles.statLabel}>Skipped</Text>
            </View>
            <View style={[styles.statBox, { borderColor: COLORS.danger }]}>
              <Text style={[styles.statNum, { color: COLORS.danger }]}>{errors}</Text>
              <Text style={styles.statLabel}>Errors</Text>
            </View>
          </View>
        )}

        {/* Running indicator */}
        {running && (
          <View style={styles.progressBox}>
            <ActivityIndicator color={COLORS.primary} size="small" />
            <Text style={styles.progressText}>Creating accounts... Please wait</Text>
          </View>
        )}

        {/* Done message */}
        {done && (
          <TouchableOpacity
            style={styles.goLoginBtn}
            onPress={() => navigation.navigate('Login')}
            activeOpacity={0.85}
          >
            <Text style={styles.goLoginText}>✅ Done! Go to Login →</Text>
          </TouchableOpacity>
        )}

        {/* Start Button */}
        {!running && !done && (
          <TouchableOpacity style={styles.startBtn} onPress={runSetup} activeOpacity={0.85}>
            <Text style={styles.startBtnText}>🚀 Create All Accounts</Text>
          </TouchableOpacity>
        )}

        {/* Log output */}
        {logs.length > 0 && (
          <View style={styles.logBox}>
            <Text style={styles.logTitle}>Log:</Text>
            {logs.map((l, i) => (
              <Text key={i} style={styles.logLine}>{l}</Text>
            ))}
          </View>
        )}

      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root:   { flex: 1, backgroundColor: COLORS.offWhite },
  scroll: { padding: 20, paddingBottom: 40 },

  header: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 20, paddingVertical: 22,
  },
  headerTitle: { fontSize: 22, fontWeight: 'bold', color: COLORS.accent },
  headerSub:   { fontSize: 13, color: '#A5D6A7', marginTop: 4 },

  infoBox: {
    backgroundColor: COLORS.lightGreen, borderRadius: RADIUS.md,
    padding: 16, marginBottom: 16,
    borderLeftWidth: 4, borderLeftColor: COLORS.primary,
  },
  infoTitle: { fontSize: 13, fontWeight: 'bold', color: COLORS.primary, marginBottom: 8 },
  infoItem:  { fontSize: 13, color: COLORS.darkGray, marginBottom: 4 },

  credBox: {
    backgroundColor: COLORS.card, borderRadius: RADIUS.md,
    padding: 16, marginBottom: 20, ...SHADOW,
  },
  credTitle:   { fontSize: 13, fontWeight: 'bold', color: COLORS.darkGray, marginBottom: 12 },
  credRow:     { marginBottom: 6 },
  credLabel:   { fontSize: 13, fontWeight: '700', color: COLORS.primary },
  credValue:   { fontSize: 13, color: COLORS.text },
  credPass:    { fontSize: 12, color: COLORS.gray },
  credDivider: { height: 1, backgroundColor: COLORS.lightGray, marginVertical: 10 },

  statsRow: {
    flexDirection: 'row', justifyContent: 'space-between',
    marginBottom: 16, gap: 8,
  },
  statBox: {
    flex: 1, borderWidth: 2, borderRadius: RADIUS.md,
    padding: 12, alignItems: 'center', backgroundColor: COLORS.card,
  },
  statNum:   { fontSize: 28, fontWeight: 'bold' },
  statLabel: { fontSize: 11, color: COLORS.gray, marginTop: 2 },

  progressBox: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: COLORS.lightGreen, borderRadius: RADIUS.md,
    padding: 14, marginBottom: 16,
  },
  progressText: { fontSize: 14, color: COLORS.primary, fontWeight: '600' },

  startBtn: {
    backgroundColor: COLORS.accent, borderRadius: RADIUS.lg,
    paddingVertical: 16, alignItems: 'center', ...SHADOW,
  },
  startBtnText: { fontSize: 16, fontWeight: 'bold', color: COLORS.primary },

  goLoginBtn: {
    backgroundColor: COLORS.primary, borderRadius: RADIUS.lg,
    paddingVertical: 16, alignItems: 'center', marginBottom: 16, ...SHADOW,
  },
  goLoginText: { fontSize: 16, fontWeight: 'bold', color: COLORS.accent },

  logBox: {
    backgroundColor: '#1A1A1A', borderRadius: RADIUS.md,
    padding: 14, marginTop: 16,
  },
  logTitle: { color: '#888', fontSize: 11, marginBottom: 8, fontWeight: 'bold' },
  logLine:  { color: '#E0E0E0', fontSize: 12, marginBottom: 3, fontFamily: 'monospace' },
});
