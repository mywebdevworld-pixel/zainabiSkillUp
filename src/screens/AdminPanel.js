import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  ActivityIndicator, Alert, RefreshControl,
} from 'react-native';
import {
  collection, query, orderBy, getDocs, where, limit,
  updateDoc, doc,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { useAuth } from '../context/AuthContext';
import { COLORS, RADIUS, SHADOW } from '../config/theme';

export default function AdminPanel({ navigation }) {
  const { logout } = useAuth();
  const [stats,      setStats]      = useState({ tasks: 0, submissions: 0, darasgahs: 0, winners: 0 });
  const [activeTask, setActiveTask] = useState(null);
  const [loading,    setLoading]    = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchStats = useCallback(async () => {
    try {
      const [tasksSnap, subsSnap, winnersSnap] = await Promise.all([
        getDocs(collection(db, 'tasks')),
        getDocs(collection(db, 'submissions')),
        getDocs(collection(db, 'winners')),
      ]);

      // Active task
      const activeQ = query(collection(db, 'tasks'), where('isActive', '==', true));
      const activeSnap = await getDocs(activeQ);
      if (!activeSnap.empty) {
        const activeTasks = activeSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
        activeTasks.sort(
          (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
        );
        setActiveTask(activeTasks[0]);
      } else {
        setActiveTask(null);
      }

      setStats({
        tasks:       tasksSnap.size,
        submissions: subsSnap.size,
        darasgahs:   50,
        winners:     winnersSnap.size,
      });
    } catch (err) {
      console.log('Admin stats error:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchStats(); }, [fetchStats]);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchStats();
    setRefreshing(false);
  };

  const deactivateTask = async () => {
    if (!activeTask) return;
    Alert.alert('Deactivate Task', 'This will hide the task from home page. Continue?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Deactivate', style: 'destructive', onPress: async () => {
          await updateDoc(doc(db, 'tasks', activeTask.id), { isActive: false });
          await fetchStats();
          Alert.alert('Done', 'Task deactivated.');
        },
      },
    ]);
  };

  if (loading) {
    return <View style={styles.centered}><ActivityIndicator size="large" color={COLORS.primary} /></View>;
  }

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.scroll}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />}
    >
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>⚙️ Admin Panel</Text>
          <Text style={styles.headerSub}>Manage tasks, submissions & winners</Text>
        </View>
        <TouchableOpacity onPress={() => Alert.alert('Logout', 'Logout admin?', [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Logout', style: 'destructive', onPress: logout },
        ])}>
          <Text style={styles.logoutText}>Logout 🚪</Text>
        </TouchableOpacity>
      </View>

      {/* Stats Row */}
      <View style={styles.statsRow}>
        {[
          { label: 'Tasks',       value: stats.tasks,       icon: '📋' },
          { label: 'Submissions', value: stats.submissions, icon: '📤' },
          { label: 'Makatib',     value: stats.darasgahs,  icon: '🕌' },
          { label: 'Winners',     value: stats.winners,    icon: '🏆' },
        ].map(s => (
          <View key={s.label} style={styles.statCard}>
            <Text style={styles.statIcon}>{s.icon}</Text>
            <Text style={styles.statValue}>{s.value}</Text>
            <Text style={styles.statLabel}>{s.label}</Text>
          </View>
        ))}
      </View>

      {/* Active Task Preview */}
      <View style={styles.section}>
        <Text style={styles.sectionLabel}>📋 ACTIVE TASK</Text>
        {activeTask ? (
          <View style={styles.taskCard}>
            <Text style={styles.taskTitle}>{activeTask.title}</Text>
            <Text style={styles.taskDesc} numberOfLines={2}>{activeTask.description}</Text>
            <TouchableOpacity style={styles.deactivateBtn} onPress={deactivateTask}>
              <Text style={styles.deactivateBtnText}>🔴 Deactivate Task</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyText}>No active task. Publish one below.</Text>
          </View>
        )}
      </View>

      {/* Action Buttons */}
      <View style={styles.section}>
        <Text style={styles.sectionLabel}>⚡ ACTIONS</Text>

        <TouchableOpacity
          style={styles.actionBtn}
          onPress={() => navigation.navigate('PublishTask')}
          activeOpacity={0.85}
        >
          <Text style={styles.actionIcon}>📋</Text>
          <View style={styles.actionTextBox}>
            <Text style={styles.actionTitle}>Publish New Task</Text>
            <Text style={styles.actionSub}>Create a new challenge for all darasgahs</Text>
          </View>
          <Text style={styles.actionArrow}>›</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.actionBtn}
          onPress={() => navigation.navigate('Submissions')}
          activeOpacity={0.85}
        >
          <Text style={styles.actionIcon}>📤</Text>
          <View style={styles.actionTextBox}>
            <Text style={styles.actionTitle}>View All Submissions</Text>
            <Text style={styles.actionSub}>Review work submitted by darasgahs</Text>
          </View>
          <Text style={styles.actionArrow}>›</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.actionBtn, { borderLeftColor: COLORS.accent }]}
          onPress={() => navigation.navigate('DeclareWinner')}
          activeOpacity={0.85}
        >
          <Text style={styles.actionIcon}>🏆</Text>
          <View style={styles.actionTextBox}>
            <Text style={styles.actionTitle}>Declare Winner</Text>
            <Text style={styles.actionSub}>Announce the winning darasgah on home page</Text>
          </View>
          <Text style={styles.actionArrow}>›</Text>
        </TouchableOpacity>
      </View>

      <TouchableOpacity style={styles.homeBtn} onPress={() => navigation.navigate('Home')}>
        <Text style={styles.homeBtnText}>🏠 View Home Page</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root:    { flex: 1, backgroundColor: COLORS.offWhite },
  scroll:  { paddingBottom: 40 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },

  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: COLORS.primary, paddingHorizontal: 20, paddingVertical: 20,
  },
  headerTitle: { fontSize: 20, fontWeight: 'bold', color: COLORS.accent },
  headerSub:   { fontSize: 12, color: '#A5D6A7', marginTop: 2 },
  logoutText:  { color: COLORS.lightGray, fontSize: 13 },

  statsRow: {
    flexDirection: 'row', flexWrap: 'wrap',
    paddingHorizontal: 12, paddingTop: 16, gap: 8,
    justifyContent: 'space-between',
  },
  statCard: {
    backgroundColor: COLORS.card, borderRadius: RADIUS.md,
    padding: 14, alignItems: 'center',
    width: '47%', ...SHADOW,
  },
  statIcon:  { fontSize: 26, marginBottom: 6 },
  statValue: { fontSize: 24, fontWeight: 'bold', color: COLORS.primary },
  statLabel: { fontSize: 11, color: COLORS.gray, marginTop: 2 },

  section:      { marginHorizontal: 16, marginTop: 20 },
  sectionLabel: { fontSize: 12, fontWeight: '800', color: COLORS.primary, letterSpacing: 1.5, marginBottom: 10 },

  taskCard: {
    backgroundColor: COLORS.card, borderRadius: RADIUS.lg,
    padding: 16, ...SHADOW, borderLeftWidth: 4, borderLeftColor: COLORS.primary,
  },
  taskTitle:     { fontSize: 16, fontWeight: 'bold', color: COLORS.text, marginBottom: 6 },
  taskDesc:      { fontSize: 13, color: COLORS.subText },
  deactivateBtn: {
    marginTop: 12, borderRadius: RADIUS.sm, borderWidth: 1.5,
    borderColor: COLORS.danger, paddingVertical: 8, alignItems: 'center',
  },
  deactivateBtnText: { color: COLORS.danger, fontWeight: '700', fontSize: 13 },

  emptyCard: {
    backgroundColor: COLORS.card, borderRadius: RADIUS.lg,
    padding: 16, alignItems: 'center', ...SHADOW,
  },
  emptyText: { color: COLORS.gray, fontSize: 13 },

  actionBtn: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: COLORS.card, borderRadius: RADIUS.lg,
    padding: 16, marginBottom: 10, ...SHADOW,
    borderLeftWidth: 4, borderLeftColor: COLORS.primary,
  },
  actionIcon:    { fontSize: 28, marginRight: 14 },
  actionTextBox: { flex: 1 },
  actionTitle:   { fontSize: 15, fontWeight: '700', color: COLORS.text },
  actionSub:     { fontSize: 12, color: COLORS.subText, marginTop: 2 },
  actionArrow:   { fontSize: 22, color: COLORS.gray },

  homeBtn: {
    marginHorizontal: 16, marginTop: 24, borderRadius: RADIUS.lg,
    borderWidth: 2, borderColor: COLORS.primary,
    paddingVertical: 12, alignItems: 'center',
  },
  homeBtnText: { fontSize: 15, fontWeight: '700', color: COLORS.primary },
});
