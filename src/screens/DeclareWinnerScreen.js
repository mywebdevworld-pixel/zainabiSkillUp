import React, { useState, useEffect } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  ScrollView, Alert, ActivityIndicator, KeyboardAvoidingView, Platform, FlatList,
} from 'react-native';
import {
  collection, query, orderBy, getDocs, addDoc, where, limit, deleteDoc, doc,
} from 'firebase/firestore';
import { db } from '../config/firebase';
import { COLORS, RADIUS, SHADOW } from '../config/theme';

export default function DeclareWinnerScreen({ navigation }) {
  const [submissions,   setSubmissions]   = useState([]);
  const [activeTask,    setActiveTask]    = useState(null);
  const [currentWinner, setCurrentWinner] = useState(null);
  const [selectedSub,   setSelectedSub]  = useState(null);
  const [announcement,  setAnnouncement] = useState('');
  const [loading,       setLoading]       = useState(true);
  const [saving,        setSaving]        = useState(false);

  useEffect(() => {
    const fetch = async () => {
      try {
        // Active task
        const taskQ = query(collection(db, 'tasks'), where('isActive', '==', true));
        const taskSnap = await getDocs(taskQ);
        let task = null;
        if (!taskSnap.empty) {
          const activeTasks = taskSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
          activeTasks.sort(
            (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
          );
          task = activeTasks[0];
        }
        setActiveTask(task);

        if (task) {
          const winnerQ = query(
            collection(db, 'winners'),
            where('taskId', '==', task.id)
          );
          const winnerSnap = await getDocs(winnerQ);
          const winnerList = winnerSnap.docs.map(d => ({ id: d.id, ...d.data() }));
          winnerList.sort(
            (a, b) => new Date(b.declaredAt || 0).getTime() - new Date(a.declaredAt || 0).getTime()
          );
          setCurrentWinner(winnerList[0] || null);

          const subsQ = query(
            collection(db, 'submissions'),
            where('taskId', '==', task.id)
          );
          const subsSnap = await getDocs(subsQ);
          const all = subsSnap.docs.map(d => ({ id: d.id, ...d.data() }));
          // Sort descending so first occurrence per maktab = latest (final)
          all.sort((a, b) => new Date(b.submittedAt || 0).getTime() - new Date(a.submittedAt || 0).getTime());
          const seen = new Map();
          const finalSubs = [];
          for (const sub of all) {
            if (!seen.has(sub.darasgahId)) {
              seen.set(sub.darasgahId, true);
              finalSubs.push(sub);
            }
          }
          // Sort by maktab name for display
          finalSubs.sort((a, b) => (a.darasgahName || '').localeCompare(b.darasgahName || ''));
          setSubmissions(finalSubs);
        } else {
          setCurrentWinner(null);
          setSubmissions([]);
        }
      } catch (err) {
        console.log('DeclareWinner fetch error:', err);
      } finally {
        setLoading(false);
      }
    };
    fetch();
  }, []);

  const handleDeclare = async () => {
    if (!selectedSub) {
      Alert.alert('Select Winner', 'Please select a maktab submission as the winner.');
      return;
    }

    Alert.alert(
      '🏆 Declare Winner',
      `Declare ${selectedSub.darasgahName} as winner for "${activeTask?.title}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Declare!', onPress: async () => {
            setSaving(true);
            try {
              const existingWinnerQ = query(
                collection(db, 'winners'),
                where('taskId', '==', activeTask.id)
              );
              const existingWinnerSnap = await getDocs(existingWinnerQ);
              for (const winnerDoc of existingWinnerSnap.docs) {
                await deleteDoc(doc(db, 'winners', winnerDoc.id));
              }

              const winnerMediaTypes = selectedSub.mediaTypes || [];
              const winnerMediaUrls = selectedSub.mediaUrls || [];
              const winnerVideoIndex = winnerMediaTypes.findIndex((type) => type === 'video');
              const winnerVideoUrl = winnerVideoIndex >= 0 ? winnerMediaUrls[winnerVideoIndex] : null;

              await addDoc(collection(db, 'winners'), {
                darasgahId:   selectedSub.darasgahId,
                darasgahName: selectedSub.darasgahName,
                username:     selectedSub.username,
                taskId:       activeTask.id,
                taskTitle:    activeTask.title,
                submissionId: selectedSub.id,
                winnerVideoUrl,
                winnerVideoType: winnerVideoUrl ? 'video' : null,
                announcement: announcement.trim() || `Congratulations to ${selectedSub.darasgahName} for winning this challenge!`,
                declaredAt:   new Date().toISOString(),
              });

              Alert.alert('🎉 Winner Declared!', `${selectedSub.darasgahName} has been announced as winner on the home page.`);
              setSelectedSub(null);
              setAnnouncement('');
              const refreshedWinnerQ = query(
                collection(db, 'winners'),
                where('taskId', '==', activeTask.id)
              );
              const refreshedWinnerSnap = await getDocs(refreshedWinnerQ);
              const refreshedWinners = refreshedWinnerSnap.docs.map(d => ({ id: d.id, ...d.data() }));
              refreshedWinners.sort(
                (a, b) => new Date(b.declaredAt || 0).getTime() - new Date(a.declaredAt || 0).getTime()
              );
              setCurrentWinner(refreshedWinners[0] || null);
            } catch (err) {
              console.log('Declare error:', err);
              Alert.alert('Error', 'Failed to declare winner. Try again.');
            } finally {
              setSaving(false);
            }
          },
        },
      ]
    );
  };

  const handleRemoveWinner = async () => {
    if (!currentWinner) return;

    Alert.alert(
      'Remove Winner',
      `Remove ${currentWinner.darasgahName} as winner for this task?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            setSaving(true);
            try {
              await deleteDoc(doc(db, 'winners', currentWinner.id));
              setCurrentWinner(null);
              Alert.alert('Removed', 'Winner has been removed successfully.');
            } catch (err) {
              console.log('Remove winner error:', err);
              Alert.alert('Error', 'Failed to remove winner. Try again.');
            } finally {
              setSaving(false);
            }
          },
        },
      ]
    );
  };

  if (loading) {
    return <View style={styles.centered}><ActivityIndicator size="large" color={COLORS.primary} /></View>;
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView style={styles.root} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">

        {activeTask ? (
          <View style={styles.taskInfoBox}>
            <Text style={styles.taskInfoLabel}>Task:</Text>
            <Text style={styles.taskInfoTitle}>{activeTask.title}</Text>
            <Text style={styles.subCount}>{submissions.length} submission(s) received</Text>
          </View>
        ) : (
          <View style={styles.noTaskBox}>
            <Text style={styles.noTaskText}>⚠️ No active task found. Publish a task first.</Text>
          </View>
        )}

        {submissions.length > 0 ? (
          <>
            {currentWinner && (
              <View style={styles.currentWinnerBox}>
                <Text style={styles.currentWinnerLabel}>CURRENT WINNER</Text>
                <Text style={styles.currentWinnerName}>{currentWinner.darasgahName}</Text>
                <Text style={styles.currentWinnerMessage}>
                  {currentWinner.announcement}
                </Text>
                <TouchableOpacity
                  style={[styles.removeWinnerBtn, saving && { opacity: 0.6 }]}
                  onPress={handleRemoveWinner}
                  disabled={saving}
                >
                  <Text style={styles.removeWinnerText}>🗑️ Remove Winner</Text>
                </TouchableOpacity>
              </View>
            )}

            <Text style={styles.sectionLabel}>SELECT WINNER</Text>
            {submissions.map((sub) => (
              <TouchableOpacity
                key={sub.id}
                style={[styles.subCard, selectedSub?.id === sub.id && styles.subCardSelected]}
                onPress={() => setSelectedSub(sub)}
                activeOpacity={0.85}
              >
                <View style={styles.subCardLeft}>
                  <View style={[styles.radio, selectedSub?.id === sub.id && styles.radioSelected]} />
                </View>
                <View style={styles.subCardBody}>
                  <Text style={styles.subDarasgahName}>{sub.darasgahName}</Text>
                  <Text style={styles.subDesc} numberOfLines={2}>{sub.description}</Text>
                  <Text style={styles.subMeta}>
                    📎 {sub.mediaUrls?.length || 0} file(s) · {new Date(sub.submittedAt).toLocaleDateString()}
                  </Text>
                </View>
                {selectedSub?.id === sub.id && (
                  <Text style={styles.selectedBadge}>🏆</Text>
                )}
              </TouchableOpacity>
            ))}

            <Text style={styles.sectionLabel}>WINNER ANNOUNCEMENT MESSAGE</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              multiline
              numberOfLines={4}
              placeholder="Write a congratulatory message (optional). Default message will be used if left empty."
              placeholderTextColor={COLORS.gray}
              value={announcement}
              onChangeText={setAnnouncement}
              textAlignVertical="top"
            />

            <TouchableOpacity
              style={[styles.declareBtn, (!selectedSub || saving) && { opacity: 0.6 }]}
              onPress={handleDeclare}
              disabled={!selectedSub || saving}
              activeOpacity={0.85}
            >
              {saving
                ? <ActivityIndicator color={COLORS.primary} />
                : <Text style={styles.declareBtnText}>🏆 Declare Winner</Text>
              }
            </TouchableOpacity>
          </>
        ) : activeTask ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyIcon}>📭</Text>
            <Text style={styles.emptyText}>No submissions yet for this task.</Text>
          </View>
        ) : null}

      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root:    { flex: 1, backgroundColor: COLORS.offWhite },
  scroll:  { padding: 20, paddingBottom: 40 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },

  taskInfoBox: {
    backgroundColor: COLORS.primary, borderRadius: RADIUS.lg,
    padding: 16, marginBottom: 20,
  },
  taskInfoLabel: { fontSize: 11, color: '#A5D6A7', fontWeight: '600', marginBottom: 4 },
  taskInfoTitle: { fontSize: 17, fontWeight: 'bold', color: COLORS.accent },
  subCount:      { fontSize: 12, color: '#C8E6C9', marginTop: 6 },

  currentWinnerBox: {
    backgroundColor: '#FFF8E1', borderRadius: RADIUS.md,
    padding: 16, marginBottom: 16,
    borderLeftWidth: 4, borderLeftColor: COLORS.accent,
  },
  currentWinnerLabel: { fontSize: 11, fontWeight: '800', color: COLORS.accentDark, letterSpacing: 1 },
  currentWinnerName: { fontSize: 18, fontWeight: 'bold', color: COLORS.primary, marginTop: 6 },
  currentWinnerMessage: { fontSize: 13, color: COLORS.darkGray, marginTop: 6, lineHeight: 19 },
  removeWinnerBtn: {
    marginTop: 12, borderRadius: RADIUS.sm, borderWidth: 1.5,
    borderColor: COLORS.danger, paddingVertical: 10, alignItems: 'center',
  },
  removeWinnerText: { color: COLORS.danger, fontWeight: '700', fontSize: 13 },

  noTaskBox: {
    backgroundColor: '#FFF3E0', borderRadius: RADIUS.md,
    padding: 16, marginBottom: 20,
  },
  noTaskText: { fontSize: 14, color: COLORS.accentDark, textAlign: 'center' },

  sectionLabel: {
    fontSize: 11, fontWeight: '800', color: COLORS.primary,
    letterSpacing: 1.5, marginBottom: 10, marginTop: 10,
  },

  subCard: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: COLORS.card, borderRadius: RADIUS.md,
    padding: 14, marginBottom: 10, ...SHADOW,
    borderWidth: 2, borderColor: 'transparent',
  },
  subCardSelected: { borderColor: COLORS.accent, backgroundColor: '#FFFDE7' },

  subCardLeft:     { marginRight: 12 },
  radio: {
    width: 22, height: 22, borderRadius: 11,
    borderWidth: 2, borderColor: COLORS.gray,
  },
  radioSelected: { borderColor: COLORS.primary, backgroundColor: COLORS.primary },

  subCardBody:     { flex: 1 },
  subDarasgahName: { fontSize: 15, fontWeight: 'bold', color: COLORS.text },
  subDesc:         { fontSize: 12, color: COLORS.subText, marginTop: 3 },
  subMeta:         { fontSize: 11, color: COLORS.gray, marginTop: 5 },

  selectedBadge:   { fontSize: 24 },

  input: {
    backgroundColor: COLORS.card, borderRadius: RADIUS.sm,
    borderWidth: 1.5, borderColor: COLORS.lightGray,
    paddingHorizontal: 14, paddingVertical: 12,
    fontSize: 14, color: COLORS.text,
  },
  textArea: { minHeight: 100 },

  declareBtn: {
    backgroundColor: COLORS.accent, borderRadius: RADIUS.lg,
    paddingVertical: 16, alignItems: 'center', marginTop: 24, ...SHADOW,
  },
  declareBtnText: { fontSize: 16, fontWeight: 'bold', color: COLORS.primary },

  emptyBox:  { alignItems: 'center', padding: 32 },
  emptyIcon: { fontSize: 40, marginBottom: 10 },
  emptyText: { fontSize: 14, color: COLORS.gray, textAlign: 'center' },
});
