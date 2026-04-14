import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  ActivityIndicator, Alert, Image, RefreshControl,
  Modal, TextInput, Platform,
} from 'react-native';
import {
  collection, query, where, orderBy, getDocs, addDoc,
  doc, getDoc, updateDoc, serverTimestamp, limit,
} from 'firebase/firestore';
import * as ImagePicker from 'expo-image-picker';
import { db } from '../config/firebase';
import { uploadToCloudinary } from '../config/cloudinary';
import { useAuth } from '../context/AuthContext';
import { COLORS, RADIUS, SHADOW } from '../config/theme';

export default function DarasgahDashboard({ navigation }) {
  const { user, userProfile, logout } = useAuth();
  const MAX_VIDEO_SIZE_BYTES = 150 * 1024 * 1024;

  const [activeTask,    setActiveTask]    = useState(null);
  const [submission,    setSubmission]    = useState(null);
  const [pastSubmits,   setPastSubmits]   = useState([]);
  const [loading,       setLoading]       = useState(true);
  const [refreshing,    setRefreshing]    = useState(false);
  const [uploading,     setUploading]     = useState(false);
  const [uploadPct,     setUploadPct]     = useState(0);
  const [modalVisible,  setModalVisible]  = useState(false);
  const [description,   setDescription]  = useState('');
  const [selectedMedia, setSelectedMedia] = useState([]);

  const fetchData = useCallback(async () => {
    try {
      // Active task
      const taskQ = query(
        collection(db, 'tasks'),
        where('isActive', '==', true)
      );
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
        // Check if this darasgah already submitted
        const subQ = query(
          collection(db, 'submissions'),
          where('darasgahId', '==', user.uid),
          where('taskId', '==', task.id)
        );
        const subSnap = await getDocs(subQ);
        setSubmission(subSnap.empty ? null : { id: subSnap.docs[0].id, ...subSnap.docs[0].data() });
      } else {
        setSubmission(null);
      }

      // Past submissions by this darasgah
      const pastQ = query(
        collection(db, 'submissions'),
        where('darasgahId', '==', user.uid),
        orderBy('submittedAt', 'desc')
      );
      const pastSnap = await getDocs(pastQ);
      setPastSubmits(pastSnap.docs.map(d => ({ id: d.id, ...d.data() })));

    } catch (err) {
      console.log('Dashboard fetch error:', err);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchData();
    setRefreshing(false);
  };

  // ── Media Picker ──────────────────────────────────────────────────────────
  const sanitizeVideoAssets = (assets = []) => {
    const valid = [];
    let rejectedCount = 0;

    for (const asset of assets) {
      const isVideo = asset?.type === 'video';
      const size = asset?.fileSize;

      if (!isVideo) {
        rejectedCount += 1;
        continue;
      }

      if (typeof size === 'number' && size > MAX_VIDEO_SIZE_BYTES) {
        rejectedCount += 1;
        continue;
      }

      valid.push(asset);
    }

    if (rejectedCount > 0) {
      Alert.alert(
        'Some files were skipped',
        'Only videos up to 150MB are allowed.'
      );
    }

    return valid;
  };

  const pickMedia = async () => {
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission needed', 'Please allow access to your media library.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Videos,
      allowsMultipleSelection: true,
      quality: 1,
      videoMaxDuration: 120,
    });
    if (!result.canceled) {
      const validAssets = sanitizeVideoAssets(result.assets);
      if (validAssets.length > 0) {
        setSelectedMedia(prev => [...prev, ...validAssets]);
      }
    }
  };

  const pickFromCamera = async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert('Permission needed', 'Please allow camera access.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Videos,
      quality: 1,
      videoMaxDuration: 120,
    });
    if (!result.canceled) {
      const validAssets = sanitizeVideoAssets(result.assets);
      if (validAssets.length > 0) {
        setSelectedMedia(prev => [...prev, ...validAssets]);
      }
    }
  };

  const removeMedia = (index) => {
    setSelectedMedia(prev => prev.filter((_, i) => i !== index));
  };

  // ── Upload to Cloudinary (free, no billing) ───────────────────────────────
  const uploadFile = async (asset) => {
    return await uploadToCloudinary(asset, (pct) => setUploadPct(pct));
  };

  // ── Submit Work ───────────────────────────────────────────────────────────
  const handleSubmit = async () => {
    if (!description.trim()) {
      Alert.alert('Description Required', 'Please add a description for your submission.');
      return;
    }
    if (selectedMedia.length === 0) {
      Alert.alert('No Video Selected', 'Please select at least one video.');
      return;
    }

    const invalidFile = selectedMedia.find(
      (asset) => asset?.type !== 'video' || (typeof asset?.fileSize === 'number' && asset.fileSize > MAX_VIDEO_SIZE_BYTES)
    );
    if (invalidFile) {
      Alert.alert('Invalid File', 'Only videos up to 150MB are allowed.');
      return;
    }

    setUploading(true);
    try {
      const mediaResults = [];
      for (const asset of selectedMedia) {
        const result = await uploadFile(asset);
        mediaResults.push(result);
      }

      const submitData = {
        darasgahId:   user.uid,
        darasgahName: userProfile.name,
        username:     userProfile.username,
        taskId:       activeTask.id,
        taskTitle:    activeTask.title,
        description:  description.trim(),
        mediaUrls:    mediaResults.map(r => r.url),
        mediaTypes:   mediaResults.map(r => r.type),
        submittedAt:  new Date().toISOString(),
        status:       'submitted',
      };

      if (submission) {
        // Update existing submission
        await updateDoc(doc(db, 'submissions', submission.id), submitData);
        Alert.alert('Updated! ✅', 'Your submission has been updated.');
      } else {
        await addDoc(collection(db, 'submissions'), submitData);
        Alert.alert('Submitted! ✅', 'Your work has been submitted successfully.');
      }

      setModalVisible(false);
      setDescription('');
      setSelectedMedia([]);
      await fetchData();
    } catch (err) {
      console.log('Submit error:', err);
      Alert.alert('Upload Error', 'Something went wrong. Please try again.');
    } finally {
      setUploading(false);
      setUploadPct(0);
    }
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '';
    return new Date(dateStr).toLocaleDateString('en-PK', {
      year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
    });
  };

  if (loading) {
    return (
      <View style={styles.centered}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} colors={[COLORS.primary]} />}
      >
        {/* Profile Bar */}
        <View style={styles.profileBar}>
          <View>
            <Text style={styles.profileName}>{userProfile?.name}</Text>
            <Text style={styles.profileUsername}>@{userProfile?.username}</Text>
          </View>
          <TouchableOpacity onPress={() => Alert.alert('Logout', 'Are you sure?', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Logout', style: 'destructive', onPress: logout },
          ])}>
            <Text style={styles.logoutBtn}>Logout 🚪</Text>
          </TouchableOpacity>
        </View>

        {/* Active Task */}
        <View style={styles.section}>
          <Text style={styles.sectionLabel}>📋 CURRENT TASK</Text>
          {activeTask ? (
            <View style={styles.taskCard}>
              <Text style={styles.taskTitle}>{activeTask.title}</Text>
              <Text style={styles.taskDesc}>{activeTask.description}</Text>
              {activeTask.deadline && (
                <Text style={styles.deadline}>⏰ Deadline: {formatDate(activeTask.deadline)}</Text>
              )}
            </View>
          ) : (
            <View style={styles.emptyCard}>
              <Text style={styles.emptyText}>📭 No active task right now.</Text>
            </View>
          )}
        </View>

        {/* Submission Status */}
        {activeTask && (
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>
              {submission ? '✅ YOUR SUBMISSION' : '📤 SUBMIT YOUR WORK'}
            </Text>
            {submission ? (
              <View style={styles.submittedCard}>
                <Text style={styles.submittedBadge}>✅ SUBMITTED</Text>
                <Text style={styles.submittedDesc}>{submission.description}</Text>
                <Text style={styles.submittedDate}>Submitted: {formatDate(submission.submittedAt)}</Text>
                <Text style={styles.mediaCount}>
                  📎 {submission.mediaUrls?.length || 0} file(s) attached
                </Text>

                {/* Media thumbnails */}
                {submission.mediaUrls && submission.mediaUrls.length > 0 && (
                  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10 }}>
                    {submission.mediaUrls.map((url, idx) => (
                      <View key={idx} style={styles.thumbContainer}>
                        {submission.mediaTypes[idx] === 'image' ? (
                          <Image source={{ uri: url }} style={styles.thumb} />
                        ) : (
                          <View style={[styles.thumb, styles.videoThumb]}>
                            <Text style={styles.videoIcon}>▶️</Text>
                            <Text style={styles.videoLabel}>Video</Text>
                          </View>
                        )}
                      </View>
                    ))}
                  </ScrollView>
                )}

                <TouchableOpacity
                  style={styles.updateBtn}
                  onPress={() => {
                    setDescription(submission.description || '');
                    setSelectedMedia([]);
                    setModalVisible(true);
                  }}
                >
                  <Text style={styles.updateBtnText}>✏️ Update Submission</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity
                style={styles.submitCta}
                onPress={() => setModalVisible(true)}
                activeOpacity={0.85}
              >
                <Text style={styles.submitCtaIcon}>📤</Text>
                <Text style={styles.submitCtaText}>Upload Your Work</Text>
                <Text style={styles.submitCtaSub}>Tap to add videos only (max 150MB each)</Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {/* Past Submissions */}
        {pastSubmits.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>📚 PAST SUBMISSIONS</Text>
            {pastSubmits.map((sub) => (
              <View key={sub.id} style={styles.pastCard}>
                <Text style={styles.pastTask}>{sub.taskTitle}</Text>
                <Text style={styles.pastDate}>{formatDate(sub.submittedAt)}</Text>
                <Text style={styles.pastFiles}>📎 {sub.mediaUrls?.length || 0} file(s)</Text>
              </View>
            ))}
          </View>
        )}

        {/* Back to Home */}
        <TouchableOpacity style={styles.homeBtn} onPress={() => navigation.navigate('Home')}>
          <Text style={styles.homeBtnText}>🏠 Back to Home</Text>
        </TouchableOpacity>
      </ScrollView>

      {/* ── Upload Modal ── */}
      <Modal visible={modalVisible} animationType="slide" onRequestClose={() => setModalVisible(false)}>
        <View style={styles.modalRoot}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>📤 Submit Your Work</Text>
            <TouchableOpacity onPress={() => setModalVisible(false)}>
              <Text style={styles.modalClose}>✕</Text>
            </TouchableOpacity>
          </View>

          <ScrollView style={styles.modalScroll} keyboardShouldPersistTaps="handled">
            <Text style={styles.modalLabel}>Description *</Text>
            <TextInput
              style={styles.modalTextArea}
              multiline
              numberOfLines={4}
              placeholder="Describe your work, what you learned, what you did..."
              placeholderTextColor={COLORS.gray}
              value={description}
              onChangeText={setDescription}
            />

            <Text style={styles.modalLabel}>Video Files * (Videos only, max 150MB each)</Text>

            <View style={styles.mediaPickerRow}>
              <TouchableOpacity style={styles.pickBtn} onPress={pickMedia}>
                <Text style={styles.pickBtnText}>🎬 Gallery</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.pickBtn} onPress={pickFromCamera}>
                <Text style={styles.pickBtnText}>📹 Camera</Text>
              </TouchableOpacity>
            </View>

            {selectedMedia.length > 0 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 12 }}>
                {selectedMedia.map((asset, idx) => (
                  <View key={idx} style={styles.thumbContainer}>
                    <View style={[styles.thumb, styles.videoThumb]}>
                      <Text style={styles.videoIcon}>🎬</Text>
                      <Text style={styles.videoLabel}>Video</Text>
                    </View>
                    <TouchableOpacity style={styles.removeBtn} onPress={() => removeMedia(idx)}>
                      <Text style={styles.removeBtnText}>✕</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </ScrollView>
            )}

            {uploading && (
              <View style={styles.progressBox}>
                <ActivityIndicator color={COLORS.primary} />
                <Text style={styles.progressText}>Uploading... {uploadPct}%</Text>
              </View>
            )}

            <TouchableOpacity
              style={[styles.submitBtn, uploading && { opacity: 0.6 }]}
              onPress={handleSubmit}
              disabled={uploading}
              activeOpacity={0.85}
            >
              <Text style={styles.submitBtnText}>
                {uploading ? 'Uploading...' : '✅ Submit Work'}
              </Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root:    { flex: 1, backgroundColor: COLORS.offWhite },
  scroll:  { paddingBottom: 40 },
  centered: { flex: 1, justifyContent: 'center', alignItems: 'center' },

  profileBar: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: COLORS.primary, paddingHorizontal: 20, paddingVertical: 16,
  },
  profileName:     { fontSize: 18, fontWeight: 'bold', color: COLORS.accent },
  profileUsername: { fontSize: 12, color: '#A5D6A7' },
  logoutBtn:       { fontSize: 13, color: COLORS.lightGray },

  section:     { marginHorizontal: 16, marginTop: 18 },
  sectionLabel: { fontSize: 12, fontWeight: '800', color: COLORS.primary, letterSpacing: 1.5, marginBottom: 10 },

  taskCard: {
    backgroundColor: COLORS.card, borderRadius: RADIUS.lg,
    padding: 16, ...SHADOW, borderLeftWidth: 4, borderLeftColor: COLORS.primary,
  },
  taskTitle:   { fontSize: 17, fontWeight: 'bold', color: COLORS.text, marginBottom: 6 },
  taskDesc:    { fontSize: 14, color: COLORS.subText, lineHeight: 20 },
  deadline:    { fontSize: 12, color: COLORS.accentDark, marginTop: 8, fontWeight: '600' },

  emptyCard:   { backgroundColor: COLORS.card, borderRadius: RADIUS.lg, padding: 20, alignItems: 'center', ...SHADOW },
  emptyText:   { fontSize: 14, color: COLORS.gray },

  submittedCard: {
    backgroundColor: COLORS.card, borderRadius: RADIUS.lg, padding: 16, ...SHADOW,
    borderLeftWidth: 4, borderLeftColor: COLORS.success,
  },
  submittedBadge:  { fontSize: 12, fontWeight: 'bold', color: COLORS.success, marginBottom: 8 },
  submittedDesc:   { fontSize: 14, color: COLORS.text, lineHeight: 20, marginBottom: 8 },
  submittedDate:   { fontSize: 11, color: COLORS.gray },
  mediaCount:      { fontSize: 12, color: COLORS.primary, marginTop: 4 },

  thumbContainer: { position: 'relative', marginRight: 8 },
  thumb:          { width: 80, height: 80, borderRadius: 8, backgroundColor: COLORS.lightGray },
  videoThumb:     { justifyContent: 'center', alignItems: 'center', backgroundColor: '#1B5E20' },
  videoIcon:      { fontSize: 24 },
  videoLabel:     { fontSize: 10, color: COLORS.white, marginTop: 2 },
  removeBtn: {
    position: 'absolute', top: -6, right: -6,
    backgroundColor: COLORS.danger, borderRadius: 10,
    width: 20, height: 20, justifyContent: 'center', alignItems: 'center',
  },
  removeBtnText:   { color: COLORS.white, fontSize: 10, fontWeight: 'bold' },

  updateBtn: {
    marginTop: 12, backgroundColor: COLORS.lightGreen,
    borderRadius: RADIUS.md, padding: 10, alignItems: 'center',
  },
  updateBtnText:   { fontSize: 13, fontWeight: '700', color: COLORS.primary },

  submitCta: {
    backgroundColor: COLORS.primary, borderRadius: RADIUS.lg,
    padding: 28, alignItems: 'center', ...SHADOW,
  },
  submitCtaIcon:   { fontSize: 40, marginBottom: 8 },
  submitCtaText:   { fontSize: 18, fontWeight: 'bold', color: COLORS.accent },
  submitCtaSub:    { fontSize: 12, color: '#A5D6A7', marginTop: 4 },

  pastCard: {
    backgroundColor: COLORS.card, borderRadius: RADIUS.md,
    padding: 12, marginBottom: 8, ...SHADOW,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
  },
  pastTask:   { fontSize: 13, fontWeight: '600', color: COLORS.text, flex: 1 },
  pastDate:   { fontSize: 10, color: COLORS.gray },
  pastFiles:  { fontSize: 11, color: COLORS.primary, marginLeft: 8 },

  homeBtn: {
    marginHorizontal: 16, marginTop: 24, borderRadius: RADIUS.lg,
    borderWidth: 2, borderColor: COLORS.primary,
    paddingVertical: 12, alignItems: 'center',
  },
  homeBtnText:  { fontSize: 15, fontWeight: '700', color: COLORS.primary },

  // Modal
  modalRoot:   { flex: 1, backgroundColor: COLORS.offWhite },
  modalHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: COLORS.primary, paddingHorizontal: 20, paddingVertical: 16,
  },
  modalTitle:  { fontSize: 18, fontWeight: 'bold', color: COLORS.accent },
  modalClose:  { fontSize: 22, color: COLORS.white },
  modalScroll: { padding: 20 },
  modalLabel:  { fontSize: 13, fontWeight: '700', color: COLORS.darkGray, marginBottom: 8, marginTop: 12 },
  modalTextArea: {
    backgroundColor: COLORS.card, borderRadius: RADIUS.sm,
    borderWidth: 1.5, borderColor: COLORS.lightGray,
    padding: 12, fontSize: 14, color: COLORS.text,
    minHeight: 100, textAlignVertical: 'top',
  },
  mediaPickerRow: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  pickBtn: {
    flex: 1, backgroundColor: COLORS.primary, borderRadius: RADIUS.md,
    paddingVertical: 12, alignItems: 'center',
  },
  pickBtnText:  { color: COLORS.white, fontWeight: 'bold', fontSize: 14 },

  progressBox: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: COLORS.lightGreen, borderRadius: RADIUS.sm,
    padding: 12, marginBottom: 12, gap: 10,
  },
  progressText: { fontSize: 14, color: COLORS.primary, fontWeight: '600' },

  submitBtn: {
    backgroundColor: COLORS.accent, borderRadius: RADIUS.lg,
    paddingVertical: 16, alignItems: 'center', ...SHADOW, marginTop: 8,
  },
  submitBtnText: { fontSize: 16, fontWeight: 'bold', color: COLORS.primary },
});
