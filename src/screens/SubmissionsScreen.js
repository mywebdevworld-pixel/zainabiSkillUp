import React, { useState, useEffect } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  ActivityIndicator, Image, Modal, Linking, Alert,
} from 'react-native';
import {
  collection, query, orderBy, getDocs, where, limit,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { COLORS, RADIUS, SHADOW } from '../config/theme';

export default function SubmissionsScreen({ navigation }) {
  const [submissions, setSubmissions] = useState([]);
  const [tasks,       setTasks]       = useState([]);
  const [filterTask,  setFilterTask]  = useState('all');
  const [loading,     setLoading]     = useState(true);
  const [selected,    setSelected]    = useState(null);

  useEffect(() => {
    const fetch = async () => {
      try {
        const [subSnap, taskSnap] = await Promise.all([
          getDocs(query(collection(db, 'submissions'), orderBy('submittedAt', 'desc'))),
          getDocs(query(collection(db, 'tasks'), orderBy('createdAt', 'desc'))),
        ]);
        const all = subSnap.docs.map(d => ({ id: d.id, ...d.data() }));

        // Keep only the latest submission per maktab per task (final submission)
        const seen = new Map();
        const deduped = [];
        for (const sub of all) {           // already sorted desc by submittedAt
          const key = `${sub.darasgahId}_${sub.taskId}`;
          if (!seen.has(key)) {
            seen.set(key, true);
            deduped.push({ ...sub, isFinal: true });
          }
        }

        setSubmissions(deduped);
        setTasks(taskSnap.docs.map(d => ({ id: d.id, ...d.data() })));
      } catch (err) {
        console.log('Submissions fetch error:', err);
      } finally {
        setLoading(false);
      }
    };
    fetch();
  }, []);

  const filtered = filterTask === 'all'
    ? submissions
    : submissions.filter(s => s.taskId === filterTask);

  const formatDate = (d) => d ? new Date(d).toLocaleDateString('en-PK', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';

  if (loading) {
    return <View style={styles.centered}><ActivityIndicator size="large" color={COLORS.primary} /></View>;
  }

  return (
    <View style={styles.root}>
      {/* Task Filter */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterBar} contentContainerStyle={styles.filterContent}>
        <TouchableOpacity
          style={[styles.filterChip, filterTask === 'all' && styles.filterChipActive]}
          onPress={() => setFilterTask('all')}
        >
          <Text style={[styles.filterChipText, filterTask === 'all' && styles.filterChipTextActive]}>
            All ({submissions.length})
          </Text>
        </TouchableOpacity>
        {tasks.map(t => (
          <TouchableOpacity
            key={t.id}
            style={[styles.filterChip, filterTask === t.id && styles.filterChipActive]}
            onPress={() => setFilterTask(t.id)}
          >
            <Text style={[styles.filterChipText, filterTask === t.id && styles.filterChipTextActive]} numberOfLines={1}>
              {t.title.substring(0, 20)}{t.title.length > 20 ? '...' : ''}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <ScrollView style={styles.list} contentContainerStyle={{ padding: 12, paddingBottom: 40 }}>
        {filtered.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyIcon}>📭</Text>
            <Text style={styles.emptyText}>No submissions found.</Text>
          </View>
        ) : (
          filtered.map((sub) => (
            <TouchableOpacity key={sub.id} style={styles.subCard} onPress={() => setSelected(sub)} activeOpacity={0.85}>
              <View style={styles.subRow}>
                <View style={styles.avatar}>
                  <Text style={styles.avatarText}>{sub.darasgahName?.slice(-2)}</Text>
                </View>
                <View style={styles.subInfo}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 2 }}>
                    <Text style={styles.subName}>{sub.darasgahName}</Text>
                    <View style={styles.finalBadge}><Text style={styles.finalBadgeText}>Final</Text></View>
                  </View>
                  <Text style={styles.subTask} numberOfLines={1}>{sub.taskTitle}</Text>
                  <Text style={styles.subDate}>{formatDate(sub.submittedAt)}</Text>
                </View>
                <View style={styles.subRight}>
                  <Text style={styles.mediaCount}>📎 {sub.mediaUrls?.length || 0}</Text>
                  <Text style={styles.viewText}>View ›</Text>
                </View>
              </View>
              <Text style={styles.subDesc} numberOfLines={2}>{sub.description}</Text>
            </TouchableOpacity>
          ))
        )}
      </ScrollView>

      {/* Detail Modal */}
      {selected && (
        <Modal visible animationType="slide" onRequestClose={() => setSelected(null)}>
          <View style={styles.modalRoot}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{selected.darasgahName}</Text>
              <TouchableOpacity onPress={() => setSelected(null)}>
                <Text style={styles.modalClose}>✕</Text>
              </TouchableOpacity>
            </View>
            <ScrollView style={{ padding: 20 }}>
              <Text style={styles.detailLabel}>Task</Text>
              <Text style={styles.detailValue}>{selected.taskTitle}</Text>

              <Text style={styles.detailLabel}>Submitted</Text>
              <Text style={styles.detailValue}>{formatDate(selected.submittedAt)}</Text>

              <Text style={styles.detailLabel}>Description</Text>
              <Text style={styles.detailValue}>{selected.description}</Text>

              <Text style={styles.detailLabel}>Media ({selected.mediaUrls?.length || 0} files)</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8, marginBottom: 20 }}>
                {selected.mediaUrls?.map((url, idx) => (
                  <TouchableOpacity
                    key={idx}
                    style={styles.mediaItem}
                    onPress={() => Linking.openURL(url)}
                  >
                    {selected.mediaTypes?.[idx] === 'image' ? (
                      <Image source={{ uri: url }} style={styles.mediaImage} />
                    ) : (
                      <View style={[styles.mediaImage, styles.videoItem]}>
                        <Text style={{ fontSize: 32 }}>🎬</Text>
                        <Text style={{ color: COLORS.white, fontSize: 11, marginTop: 4 }}>Tap to open</Text>
                      </View>
                    )}
                  </TouchableOpacity>
                ))}
              </ScrollView>

              <TouchableOpacity
                style={styles.declareFromHere}
                onPress={() => {
                  setSelected(null);
                  navigation.navigate('DeclareWinner');
                }}
              >
                <Text style={styles.declareFromHereText}>🏆 Go to Declare Winner</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root:    { flex: 1, backgroundColor: COLORS.offWhite },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  list:    { flex: 1 },

  filterBar:     { maxHeight: 56, backgroundColor: COLORS.primary },
  filterContent: { paddingHorizontal: 12, paddingVertical: 10, alignItems: 'center', gap: 8 },
  filterChip: {
    paddingHorizontal: 14, paddingVertical: 6,
    borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.2)',
  },
  filterChipActive:     { backgroundColor: COLORS.accent },
  filterChipText:       { color: COLORS.white, fontSize: 12, fontWeight: '600' },
  filterChipTextActive: { color: COLORS.primary },

  subCard: {
    backgroundColor: COLORS.card, borderRadius: RADIUS.md,
    padding: 14, marginBottom: 10, ...SHADOW,
  },
  subRow:    { flexDirection: 'row', alignItems: 'center' },
  avatar: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: COLORS.primary, justifyContent: 'center', alignItems: 'center', marginRight: 12,
  },
  avatarText:  { color: COLORS.accent, fontWeight: 'bold', fontSize: 14 },
  subInfo:     { flex: 1 },
  subName:     { fontSize: 15, fontWeight: 'bold', color: COLORS.text },
  finalBadge:  { backgroundColor: COLORS.primary, borderRadius: 4, paddingHorizontal: 6, paddingVertical: 1 },
  finalBadgeText: { color: COLORS.white, fontSize: 9, fontWeight: '800', letterSpacing: 0.5 },
  subTask:     { fontSize: 12, color: COLORS.subText, marginTop: 2 },
  subDate:     { fontSize: 10, color: COLORS.gray, marginTop: 2 },
  subRight:    { alignItems: 'flex-end' },
  mediaCount:  { fontSize: 13, color: COLORS.primary },
  viewText:    { fontSize: 12, color: COLORS.primary, fontWeight: '600', marginTop: 4 },
  subDesc:     { fontSize: 12, color: COLORS.subText, marginTop: 8, lineHeight: 18 },

  emptyBox:  { alignItems: 'center', padding: 40 },
  emptyIcon: { fontSize: 40, marginBottom: 10 },
  emptyText: { fontSize: 14, color: COLORS.gray },

  modalRoot:   { flex: 1, backgroundColor: COLORS.offWhite },
  modalHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: COLORS.primary, paddingHorizontal: 20, paddingVertical: 16,
  },
  modalTitle:  { fontSize: 18, fontWeight: 'bold', color: COLORS.accent },
  modalClose:  { fontSize: 22, color: COLORS.white },

  detailLabel: { fontSize: 11, fontWeight: '700', color: COLORS.primary, letterSpacing: 1, marginTop: 16, marginBottom: 4 },
  detailValue: { fontSize: 14, color: COLORS.text, lineHeight: 20 },

  mediaItem:   { marginRight: 10 },
  mediaImage:  { width: 130, height: 130, borderRadius: RADIUS.md, backgroundColor: COLORS.lightGray },
  videoItem:   { justifyContent: 'center', alignItems: 'center', backgroundColor: COLORS.primary },

  declareFromHere: {
    backgroundColor: COLORS.accent, borderRadius: RADIUS.lg,
    paddingVertical: 14, alignItems: 'center', marginBottom: 40, ...SHADOW,
  },
  declareFromHereText: { fontSize: 15, fontWeight: 'bold', color: COLORS.primary },
});
