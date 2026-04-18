import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  ActivityIndicator, Alert, Image, RefreshControl,
  Modal, TextInput, Platform,
} from 'react-native';
import { Video, ResizeMode } from 'expo-av';
import {
  collection, query, where, orderBy, getDocs, addDoc,
  doc, getDoc, updateDoc, serverTimestamp, limit,
} from 'firebase/firestore';
import * as ImagePicker from 'expo-image-picker';
import { updatePassword, reauthenticateWithCredential, EmailAuthProvider } from 'firebase/auth';
import { db } from '../config/firebase';
import { uploadToCloudinary } from '../config/cloudinary';
import { useAuth } from '../context/AuthContext';
import { COLORS, RADIUS, SHADOW } from '../config/theme';

export default function DarasgahDashboard({ navigation }) {
  const { user, userProfile, logout } = useAuth();
  const MAX_VIDEO_SIZE_BYTES = 100 * 1024 * 1024;

  const [activeTask,    setActiveTask]    = useState(null);
  const [submission,    setSubmission]    = useState(null);   // latest submission for active task
  const [taskSubmissions, setTaskSubmissions] = useState([]);  // all submissions for active task
  const [pastSubmits,   setPastSubmits]   = useState([]);
  const [loading,       setLoading]       = useState(true);
  const [refreshing,    setRefreshing]    = useState(false);
  const [uploading,     setUploading]     = useState(false);
  const [uploadPct,     setUploadPct]     = useState(0);
  const [modalVisible,  setModalVisible]  = useState(false);
  const [description,   setDescription]  = useState('');
  const [selectedMedia, setSelectedMedia] = useState([]);

  // Video preview
  const [previewUrl,    setPreviewUrl]    = useState(null);

  // Change password
  const [pwdModal,    setPwdModal]    = useState(false);
  const [curPwd,      setCurPwd]      = useState('');
  const [newPwd,      setNewPwd]      = useState('');
  const [confirmPwd,  setConfirmPwd]  = useState('');
  const [savingPwd,   setSavingPwd]   = useState(false);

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
        // Fetch ALL submissions for this task by this darasgah (max 2 allowed)
        const subQ = query(
          collection(db, 'submissions'),
          where('darasgahId', '==', user.uid),
          where('taskId', '==', task.id)
        );
        const subSnap = await getDocs(subQ);
        const subs = subSnap.docs.map(d => ({ id: d.id, ...d.data() }));
        subs.sort((a, b) => new Date(b.submittedAt || 0) - new Date(a.submittedAt || 0));
        setTaskSubmissions(subs);
        setSubmission(subs.length > 0 ? subs[0] : null);
      } else {
        setTaskSubmissions([]);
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

  // ── Change Password ─────────────────────────────────────────────────────
  const handleChangePassword = async () => {
    if (!curPwd || !newPwd || !confirmPwd) {
      Alert.alert('Missing Fields', 'Please fill in all fields.');
      return;
    }
    if (newPwd.length < 6) {
      Alert.alert('Too Short', 'New password must be at least 6 characters.');
      return;
    }
    if (newPwd !== confirmPwd) {
      Alert.alert('Mismatch', 'New passwords do not match.');
      return;
    }
    setSavingPwd(true);
    try {
      const credential = EmailAuthProvider.credential(user.email, curPwd);
      await reauthenticateWithCredential(user, credential);
      await updatePassword(user, newPwd);
      Alert.alert('Success ✅', 'Your password has been changed.');
      setPwdModal(false);
      setCurPwd(''); setNewPwd(''); setConfirmPwd('');
    } catch (err) {
      if (err.code === 'auth/wrong-password' || err.code === 'auth/invalid-credential') {
        Alert.alert('Incorrect Password', 'The current password you entered is wrong.');
      } else {
        Alert.alert('Error', err.message);
      }
    } finally {
      setSavingPwd(false);
    }
  };

  // ── Media Picker ──────────────────────────────────────────────────────────
  const sanitizeVideoAssets = (assets = []) => {
    const valid = [];
    const tooLarge = [];
    const notVideo = [];

    for (const asset of assets) {
      const isVideo = asset?.type === 'video';
      const size = asset?.fileSize;

      if (!isVideo) {
        notVideo.push(asset);
        continue;
      }

      if (typeof size === 'number' && size > MAX_VIDEO_SIZE_BYTES) {
        const mb = (size / (1024 * 1024)).toFixed(1);
        tooLarge.push(mb);
        continue;
      }

      valid.push(asset);
    }

    if (tooLarge.length > 0) {
      Alert.alert(
        '⚠️ File Too Large',
        `${tooLarge.length} video(s) exceeded the 100MB limit and were removed:\n\n` +
        tooLarge.map((mb, i) => `• Video ${i + 1}: ${mb} MB`).join('\n') +
        '\n\nPlease select shorter or lower-quality videos.'
      );
    } else if (notVideo.length > 0) {
      Alert.alert('Invalid File', 'Only video files are allowed.');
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
      quality: 0.5,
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
      quality: 0.5,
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

  // ── Submit Work ───────────────────────────────────────────────────────────
  const hasOversizedVideo = selectedMedia.some(
    (asset) => typeof asset?.fileSize === 'number' && asset.fileSize > MAX_VIDEO_SIZE_BYTES
  );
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
      Alert.alert('Invalid File', 'Only videos up to 100MB are allowed.');
      return;
    }

    setUploading(true);
    try {
      // Block if already replaced once
      if (submission?.hasBeenReplaced) {
        Alert.alert('Not Allowed', 'You have already replaced your submission once. No further uploads are permitted.');
        setUploading(false);
        return;
      }

      // Upload all files in parallel — much faster than sequential
      const total = selectedMedia.length;
      const perFilePct = new Array(total).fill(0);
      const mediaResults = await Promise.all(
        selectedMedia.map((asset, i) =>
          uploadToCloudinary(asset, (pct) => {
            perFilePct[i] = pct;
            const overall = Math.round(perFilePct.reduce((s, v) => s + v, 0) / total);
            setUploadPct(Math.min(overall, 100));
          })
        )
      );

      const isReplacement = !!submission;

      const submitData = {
        darasgahId:      user.uid,
        darasgahName:    userProfile.name,
        username:        userProfile.username,
        taskId:          activeTask.id,
        taskTitle:       activeTask.title,
        description:     description.trim(),
        mediaUrls:       mediaResults.map(r => r.url),
        mediaTypes:      mediaResults.map(r => r.type),
        submittedAt:     new Date().toISOString(),
        status:          'submitted',
        hasBeenReplaced: isReplacement,
      };

      if (isReplacement) {
        await updateDoc(doc(db, 'submissions', submission.id), submitData);
        Alert.alert(
          'Submission Replaced ⚠️',
          'Your previous submission has been overwritten. You cannot reupload again — this is your final submission.'
        );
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
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
            <TouchableOpacity onPress={() => setPwdModal(true)}>
              <Text style={styles.changePwdLink}>🔑 Password</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => Alert.alert('Logout', 'Are you sure?', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Logout', style: 'destructive', onPress: logout },
            ])}>
              <Text style={styles.logoutBtn}>Logout 🚪</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* ── Change Password Modal ── */}
        <Modal visible={pwdModal} transparent animationType="slide" onRequestClose={() => setPwdModal(false)}>
          <View style={styles.pwdOverlay}>
            <View style={styles.pwdSheet}>
              <Text style={styles.pwdSheetTitle}>🔑 Change Password</Text>

              <Text style={styles.pwdFieldLabel}>Current Password</Text>
              <TextInput
                style={styles.pwdInput}
                placeholder="Enter your current password"
                placeholderTextColor={COLORS.gray}
                secureTextEntry
                value={curPwd}
                onChangeText={setCurPwd}
              />

              <Text style={styles.pwdFieldLabel}>New Password</Text>
              <TextInput
                style={styles.pwdInput}
                placeholder="At least 6 characters"
                placeholderTextColor={COLORS.gray}
                secureTextEntry
                value={newPwd}
                onChangeText={setNewPwd}
              />

              <Text style={styles.pwdFieldLabel}>Confirm New Password</Text>
              <TextInput
                style={styles.pwdInput}
                placeholder="Repeat new password"
                placeholderTextColor={COLORS.gray}
                secureTextEntry
                value={confirmPwd}
                onChangeText={setConfirmPwd}
              />

              <View style={styles.pwdBtnRow}>
                <TouchableOpacity
                  style={[styles.pwdBtn, styles.pwdBtnCancel]}
                  onPress={() => { setPwdModal(false); setCurPwd(''); setNewPwd(''); setConfirmPwd(''); }}
                >
                  <Text style={styles.pwdBtnCancelText}>Cancel</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.pwdBtn, styles.pwdBtnSave]}
                  onPress={handleChangePassword}
                  disabled={savingPwd}
                >
                  {savingPwd
                    ? <ActivityIndicator size="small" color={COLORS.white} />
                    : <Text style={styles.pwdBtnSaveText}>Save Password</Text>
                  }
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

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
            <Text style={styles.sectionLabel}>📤 SUBMISSIONS</Text>

            {/* Current submission card */}
            {submission ? (
              <View style={styles.submittedCard}>
                <View style={styles.submittedCardHeader}>
                  <View style={styles.submittedBadgeBox}>
                    <Text style={styles.submittedBadgeText}>
                      {submission.hasBeenReplaced ? 'Final Submission' : 'Submitted'}
                    </Text>
                  </View>
                  <Text style={styles.submittedDate}>{formatDate(submission.submittedAt)}</Text>
                </View>
                <Text style={styles.submittedDesc}>{submission.description}</Text>
                {submission.mediaUrls && submission.mediaUrls.length > 0 && (
                  <>
                    <Text style={styles.mediaCount}>📎 {submission.mediaUrls.length} file(s) — tap to preview</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10 }}>
                      {submission.mediaUrls.map((url, i) => (
                        <TouchableOpacity key={i} style={styles.thumbContainer} onPress={() => setPreviewUrl(url)} activeOpacity={0.8}>
                          <View style={[styles.thumb, styles.videoThumb]}>
                            <Text style={styles.videoIcon}>▶️</Text>
                            <Text style={styles.videoLabel}>Video {i + 1}</Text>
                          </View>
                        </TouchableOpacity>
                      ))}
                    </ScrollView>
                  </>
                )}
              </View>
            ) : null}

            {/* Upload / Replace / Locked */}
            {!submission ? (
              <TouchableOpacity
                style={styles.uploadBtn}
                onPress={() => { setDescription(''); setSelectedMedia([]); setModalVisible(true); }}
                activeOpacity={0.85}
              >
                <Text style={styles.uploadBtnIcon}>📤</Text>
                <View>
                  <Text style={styles.uploadBtnTitle}>Upload Work</Text>
                  <Text style={styles.uploadBtnSub}>Submit your work for this task</Text>
                </View>
              </TouchableOpacity>
            ) : submission.hasBeenReplaced ? (
              <View style={styles.limitCard}>
                <Text style={styles.limitIcon}>🔒</Text>
                <Text style={styles.limitText}>Submissions Closed</Text>
                <Text style={styles.limitSub}>You have already replaced your submission. You cannot reupload again. The admin will review your work.</Text>
              </View>
            ) : (
              <TouchableOpacity
                style={[styles.uploadBtn, { backgroundColor: '#fff3cd', borderColor: '#ffc107', borderWidth: 1 }]}
                onPress={() => { setDescription(''); setSelectedMedia([]); setModalVisible(true); }}
                activeOpacity={0.85}
              >
                <Text style={styles.uploadBtnIcon}>⚠️</Text>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.uploadBtnTitle, { color: '#856404' }]}>Replace Submission</Text>
                  <Text style={[styles.uploadBtnSub, { color: '#856404', flexWrap: 'wrap' }]}>This will overwrite your current upload. You won't be able to reupload after this.</Text>
                </View>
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

      {/* ── Video Preview Modal ── */}
      <Modal visible={!!previewUrl} animationType="fade" transparent onRequestClose={() => setPreviewUrl(null)}>
        <View style={styles.previewOverlay}>
          <View style={styles.previewContainer}>
            <View style={styles.previewHeader}>
              <Text style={styles.previewTitle}>📹 Video Preview</Text>
              <TouchableOpacity onPress={() => setPreviewUrl(null)} style={styles.previewCloseBtn}>
                <Text style={styles.previewCloseText}>✕ Close</Text>
              </TouchableOpacity>
            </View>
            {previewUrl && (
              <Video
                source={{ uri: previewUrl }}
                style={styles.previewVideo}
                useNativeControls
                resizeMode={ResizeMode.CONTAIN}
                shouldPlay
              />
            )}
          </View>
        </View>
      </Modal>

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

            <Text style={styles.modalLabel}>Video Files * (Videos only, max 100MB each)</Text>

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
                <Text style={styles.progressText}>
                  {uploadPct < 100
                    ? `Uploading... ${uploadPct}%`
                    : 'Processing on server, please wait…'}
                </Text>
              </View>
            )}

            <TouchableOpacity
              style={[styles.submitBtn, (uploading || hasOversizedVideo) && { opacity: 0.4 }]}
              onPress={handleSubmit}
              disabled={uploading || hasOversizedVideo}
              activeOpacity={0.85}
            >
              <Text style={styles.submitBtnText}>
                {uploading ? 'Uploading...' : hasOversizedVideo ? '⚠️ Video Too Large' : '✅ Submit Work'}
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
  changePwdLink:   { fontSize: 13, color: COLORS.accent, fontWeight: '600' },

  // Change password modal
  pwdOverlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  pwdSheet: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 20, borderTopRightRadius: 20,
    padding: 24, paddingBottom: 40,
  },
  pwdSheetTitle:  { fontSize: 18, fontWeight: 'bold', color: COLORS.primary, marginBottom: 20 },
  pwdFieldLabel:  { fontSize: 12, fontWeight: '700', color: COLORS.subText, marginBottom: 6, marginTop: 14 },
  pwdInput: {
    borderWidth: 1.5, borderColor: COLORS.lightGray, borderRadius: RADIUS.md,
    paddingHorizontal: 14, paddingVertical: 11,
    fontSize: 14, color: COLORS.text, backgroundColor: COLORS.offWhite,
  },
  pwdBtnRow:       { flexDirection: 'row', gap: 10, marginTop: 24 },
  pwdBtn:          { flex: 1, paddingVertical: 13, borderRadius: RADIUS.md, alignItems: 'center' },
  pwdBtnCancel:    { backgroundColor: COLORS.offWhite, borderWidth: 1.5, borderColor: COLORS.lightGray },
  pwdBtnCancelText:{ color: COLORS.text, fontWeight: '700', fontSize: 14 },
  pwdBtnSave:      { backgroundColor: COLORS.primary },
  pwdBtnSaveText:  { color: COLORS.white, fontWeight: '700', fontSize: 14 },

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
    backgroundColor: COLORS.card, borderRadius: RADIUS.lg,
    padding: 16, marginBottom: 10, ...SHADOW,
    borderLeftWidth: 4, borderLeftColor: COLORS.primary,
  },
  submittedCardHeader: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', marginBottom: 10,
  },
  submittedBadgeBox: {
    backgroundColor: COLORS.primary, borderRadius: 6,
    paddingHorizontal: 10, paddingVertical: 3,
  },
  submittedBadgeText: { color: COLORS.white, fontSize: 11, fontWeight: '800', letterSpacing: 0.5 },
  submittedDesc:   { fontSize: 14, color: COLORS.text, lineHeight: 20, marginBottom: 6 },
  submittedDate:   { fontSize: 11, color: COLORS.gray },
  mediaCount:      { fontSize: 12, color: COLORS.subText, marginTop: 4 },

  attemptTracker:  { flexDirection: 'row', gap: 10, marginBottom: 14 },
  attemptSlot: {
    flex: 1, flexDirection: 'row', alignItems: 'center',
    backgroundColor: COLORS.card, borderRadius: RADIUS.md,
    padding: 12, borderWidth: 1.5, borderColor: COLORS.lightGray, gap: 10,
  },
  attemptSlotDone: { borderColor: COLORS.primary, backgroundColor: COLORS.lightGreen },
  attemptNum: {
    width: 28, height: 28, borderRadius: 14, textAlign: 'center',
    lineHeight: 28, fontWeight: 'bold', fontSize: 13,
    backgroundColor: COLORS.lightGray, color: COLORS.gray,
  },
  attemptNumDone:  { backgroundColor: COLORS.primary, color: COLORS.white },
  attemptLabel:    { fontSize: 11, color: COLORS.gray, flex: 1, lineHeight: 16 },
  attemptLabelDone:{ color: COLORS.primary, fontWeight: '600' },

  uploadBtn: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: COLORS.primary, borderRadius: RADIUS.lg,
    padding: 18, gap: 14, ...SHADOW,
  },
  uploadBtnIcon:   { fontSize: 32 },
  uploadBtnTitle:  { fontSize: 16, fontWeight: 'bold', color: COLORS.accent },
  uploadBtnSub:    { fontSize: 11, color: '#A5D6A7', marginTop: 2 },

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

  countBadge: {
    backgroundColor: COLORS.primary, borderRadius: 12,
    paddingHorizontal: 10, paddingVertical: 3,
  },
  countBadgeText:  { color: COLORS.white, fontSize: 11, fontWeight: '700' },

  limitCard: {
    backgroundColor: '#FFF8F8', borderRadius: RADIUS.lg,
    padding: 24, alignItems: 'center',
    borderWidth: 1.5, borderColor: '#FFCDD2', marginTop: 4,
  },
  limitIcon:       { fontSize: 32, marginBottom: 8 },
  limitText:       { fontSize: 15, fontWeight: 'bold', color: '#C62828' },
  limitSub:        { fontSize: 12, color: '#B71C1C', marginTop: 6, textAlign: 'center', lineHeight: 18 },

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

  // Video preview modal
  previewOverlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.92)',
    justifyContent: 'center', alignItems: 'center',
  },
  previewContainer: {
    width: '95%', backgroundColor: '#000',
    borderRadius: RADIUS.lg, overflow: 'hidden',
  },
  previewHeader: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    padding: 14, backgroundColor: '#111',
  },
  previewTitle:    { color: COLORS.white, fontWeight: '700', fontSize: 15 },
  previewCloseBtn: { paddingHorizontal: 10, paddingVertical: 4, backgroundColor: '#333', borderRadius: 8 },
  previewCloseText:{ color: COLORS.white, fontSize: 13 },
  previewVideo:    { width: '100%', height: 300 },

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
