import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  RefreshControl, Image, Linking, StatusBar, ActivityIndicator,
} from 'react-native';
import { Video, ResizeMode } from 'expo-av';
import {
  collection, query, where, orderBy, limit, getDocs, doc, getDoc,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { useAuth } from '../context/AuthContext';
import { COLORS, RADIUS, SHADOW } from '../config/theme';

export default function HomeScreen({ navigation }) {
  const { user, userProfile, isAdmin } = useAuth();

  const [activeTask,   setActiveTask]   = useState(null);
  const [winner,       setWinner]       = useState(null);
  const [pastWinners,  setPastWinners]  = useState([]);
  const [refreshing,   setRefreshing]   = useState(false);
  const [loading,      setLoading]      = useState(true);

  const fetchData = useCallback(async () => {
    try {
      // Current active task
      const taskQ = query(
        collection(db, 'tasks'),
        where('isActive', '==', true)
      );
      const taskSnap = await getDocs(taskQ);
      if (!taskSnap.empty) {
        const activeTasks = taskSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
        activeTasks.sort(
          (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
        );
        setActiveTask(activeTasks[0]);
      } else setActiveTask(null);

      // Latest winner
      const winnerQ = query(
        collection(db, 'winners'),
        orderBy('declaredAt', 'desc'),
        limit(1)
      );
      const winnerSnap = await getDocs(winnerQ);
      if (!winnerSnap.empty) setWinner({ id: winnerSnap.docs[0].id, ...winnerSnap.docs[0].data() });
      else setWinner(null);

      // Past winners (last 5)
      const pastQ = query(
        collection(db, 'winners'),
        orderBy('declaredAt', 'desc'),
        limit(6)
      );
      const pastSnap = await getDocs(pastQ);
      setPastWinners(pastSnap.docs.slice(1).map(d => ({ id: d.id, ...d.data() })));

    } catch (err) {
      console.log('Home fetch error:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchData();
    setRefreshing(false);
  };

  const handleCTA = () => {
    if (!user) {
      navigation.navigate('Login');
    } else if (isAdmin) {
      navigation.navigate('AdminPanel');
    } else {
      navigation.navigate('Dashboard');
    }
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '';
    return new Date(dateStr).toLocaleDateString('ur-PK', {
      year: 'numeric', month: 'long', day: 'numeric',
    });
  };

  return (
    <View style={styles.root}>
      <StatusBar backgroundColor={COLORS.primary} barStyle="light-content" />
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />}
      >
        {/* ── Header Banner ── */}
        <View style={styles.banner}>
          <Text style={styles.bannerTitle}>🕌 Maktab Challenge</Text>
          <Text style={styles.bannerSub}>50 Makatib · One Challenge · One Winner</Text>
        </View>

        {loading ? (
          <ActivityIndicator size="large" color={COLORS.primary} style={{ marginTop: 40 }} />
        ) : (
          <>
            <Text style={styles.footer}>
              بِسْمِ اللهِ الرَّحْمٰنِ الرَّحِيْمِ
            </Text>

            {/* ── Current Task Card ── */}
            <View style={styles.section}>
              <Text style={styles.sectionLabel}>📋 CURRENT TASK</Text>
              {activeTask ? (
                <View style={styles.taskCard}>
                  <View style={styles.taskBadge}>
                    <Text style={styles.taskBadgeText}>ACTIVE</Text>
                  </View>
                  <Text style={styles.taskTitle}>{activeTask.title}</Text>
                  <Text style={styles.taskDesc}>{activeTask.description}</Text>
                  {activeTask.deadline && (
                    <View style={styles.deadlineRow}>
                      <Text style={styles.deadlineIcon}>⏰</Text>
                      <Text style={styles.deadlineText}>
                        Deadline: {formatDate(activeTask.deadline)}
                      </Text>
                    </View>
                  )}
                  {activeTask.rules && (
                    <View style={styles.rulesBox}>
                      <Text style={styles.rulesTitle}>Rules & Instructions</Text>
                      <Text style={styles.rulesText}>{activeTask.rules}</Text>
                    </View>
                  )}
                </View>
              ) : (
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyIcon}>📭</Text>
                  <Text style={styles.emptyText}>No active task right now.</Text>
                  <Text style={styles.emptySubText}>Check back soon!</Text>
                </View>
              )}
            </View>

            {/* ── Winner Announcement ── */}
            <View style={styles.section}>
              <Text style={styles.sectionLabel}>🏆 WINNER ANNOUNCEMENT</Text>
              {winner ? (
                <View style={styles.winnerCard}>
                  <Text style={styles.winnerTrophy}>🏆</Text>
                  <Text style={styles.winnerName}>{winner.darasgahName}</Text>
                  <Text style={styles.winnerTask}>Task: {winner.taskTitle}</Text>
                  {winner.winnerVideoUrl && (
                    <Video
                      source={{ uri: winner.winnerVideoUrl }}
                      style={styles.winnerVideo}
                      useNativeControls
                      resizeMode={ResizeMode.CONTAIN}
                    />
                  )}
                  {winner.announcement && (
                    <Text style={styles.winnerAnnounce}>{winner.announcement}</Text>
                  )}
                  <Text style={styles.winnerDate}>{formatDate(winner.declaredAt)}</Text>
                </View>
              ) : (
                <View style={styles.emptyCard}>
                  <Text style={styles.emptyIcon}>🎯</Text>
                  <Text style={styles.emptyText}>No winner declared yet.</Text>
                  <Text style={styles.emptySubText}>Complete the task to compete!</Text>
                </View>
              )}
            </View>

            {/* ── Past Winners ── */}
            {pastWinners.length > 0 && (
              <View style={styles.section}>
                <Text style={styles.sectionLabel}>📜 PAST WINNERS</Text>
                {pastWinners.map((w, idx) => (
                  <View key={w.id} style={styles.pastWinnerRow}>
                    <Text style={styles.pastWinnerRank}>#{idx + 2}</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.pastWinnerName}>{w.darasgahName}</Text>
                      <Text style={styles.pastWinnerTask}>{w.taskTitle}</Text>
                    </View>
                    <Text style={styles.pastWinnerDate}>{formatDate(w.declaredAt)}</Text>
                  </View>
                ))}
              </View>
            )}

            {/* ── Action Button ── */}
            <TouchableOpacity style={styles.ctaBtn} onPress={handleCTA} activeOpacity={0.85}>
              <Text style={styles.ctaBtnText}>
                {!user
                  ? '🔐 Login to Submit Work'
                  : isAdmin
                  ? '⚙️ Go to Admin Panel'
                  : '📤 My Dashboard'}
              </Text>
            </TouchableOpacity>

            {/* ── First-Time Setup Link ── */}
            <TouchableOpacity style={styles.setupLink} onPress={() => navigation.navigate('Setup')} activeOpacity={0.7}>
              <Text style={styles.setupLinkText}>⚙️ First-Time Setup (create accounts)</Text>
            </TouchableOpacity>
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root:            { flex: 1, backgroundColor: COLORS.offWhite },
  scroll:          { paddingBottom: 40 },

  banner: {
    backgroundColor: COLORS.primary,
    paddingVertical: 28,
    paddingHorizontal: 20,
    alignItems: 'center',
  },
  bannerTitle:     { fontSize: 24, fontWeight: 'bold', color: COLORS.accent, marginBottom: 6 },
  bannerSub:       { fontSize: 13, color: '#A5D6A7', textAlign: 'center' },

  section:         { marginHorizontal: 16, marginTop: 20 },
  sectionLabel: {
    fontSize: 12, fontWeight: '800', color: COLORS.primary,
    letterSpacing: 1.5, marginBottom: 10,
  },

  taskCard: {
    backgroundColor: COLORS.card, borderRadius: RADIUS.lg,
    padding: 18, ...SHADOW,
    borderLeftWidth: 5, borderLeftColor: COLORS.primary,
  },
  taskBadge: {
    alignSelf: 'flex-start', backgroundColor: COLORS.primary,
    borderRadius: 6, paddingHorizontal: 10, paddingVertical: 3, marginBottom: 10,
  },
  taskBadgeText:   { color: COLORS.white, fontSize: 10, fontWeight: 'bold', letterSpacing: 1 },
  taskTitle:       { fontSize: 20, fontWeight: 'bold', color: COLORS.text, marginBottom: 8 },
  taskDesc:        { fontSize: 15, color: COLORS.subText, lineHeight: 22 },
  deadlineRow:     { flexDirection: 'row', alignItems: 'center', marginTop: 12 },
  deadlineIcon:    { fontSize: 16, marginRight: 6 },
  deadlineText:    { fontSize: 13, color: COLORS.accentDark, fontWeight: '600' },
  rulesBox: {
    marginTop: 14, backgroundColor: COLORS.lightGreen,
    borderRadius: RADIUS.sm, padding: 12,
  },
  rulesTitle:      { fontSize: 12, fontWeight: '700', color: COLORS.primary, marginBottom: 6 },
  rulesText:       { fontSize: 13, color: COLORS.darkGray, lineHeight: 20 },

  winnerCard: {
    backgroundColor: COLORS.primary, borderRadius: RADIUS.lg,
    padding: 22, alignItems: 'center', ...SHADOW,
  },
  winnerTrophy:    { fontSize: 52, marginBottom: 8 },
  winnerName:      { fontSize: 24, fontWeight: 'bold', color: COLORS.accent, textAlign: 'center' },
  winnerTask:      { fontSize: 13, color: '#A5D6A7', marginTop: 4, textAlign: 'center' },
  winnerVideo: {
    width: '100%', height: 220,
    backgroundColor: '#000', borderRadius: RADIUS.md,
    marginTop: 12,
  },
  winnerAnnounce:  { fontSize: 14, color: COLORS.white, marginTop: 10, textAlign: 'center', lineHeight: 20 },
  winnerDate:      { fontSize: 11, color: '#81C784', marginTop: 8 },

  pastWinnerRow: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: COLORS.card, borderRadius: RADIUS.md,
    padding: 12, marginBottom: 8, ...SHADOW,
  },
  pastWinnerRank:  { fontSize: 16, fontWeight: 'bold', color: COLORS.accent, marginRight: 12, width: 30 },
  pastWinnerName:  { fontSize: 14, fontWeight: '600', color: COLORS.text },
  pastWinnerTask:  { fontSize: 11, color: COLORS.subText },
  pastWinnerDate:  { fontSize: 10, color: COLORS.gray },

  emptyCard: {
    backgroundColor: COLORS.card, borderRadius: RADIUS.lg,
    padding: 28, alignItems: 'center', ...SHADOW,
  },
  emptyIcon:       { fontSize: 40, marginBottom: 10 },
  emptyText:       { fontSize: 15, fontWeight: '600', color: COLORS.darkGray },
  emptySubText:    { fontSize: 12, color: COLORS.gray, marginTop: 4 },

  ctaBtn: {
    marginHorizontal: 16, marginTop: 28,
    backgroundColor: COLORS.accent, borderRadius: RADIUS.lg,
    paddingVertical: 16, alignItems: 'center', ...SHADOW,
  },
  ctaBtnText:      { fontSize: 16, fontWeight: 'bold', color: COLORS.primary },

  footer: {
    textAlign: 'center', marginTop: 24,
    color: COLORS.gray, fontSize: 16, fontStyle: 'italic',
  },
  setupLink: {
    alignItems: 'center', marginTop: 16, paddingVertical: 8,
  },
  setupLinkText: {
    fontSize: 12, color: COLORS.gray,
    textDecorationLine: 'underline',
  },
});
