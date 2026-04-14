import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  ScrollView, Alert, ActivityIndicator, KeyboardAvoidingView, Platform,
} from 'react-native';
import { collection, addDoc, getDocs, query, where, updateDoc, doc } from 'firebase/firestore';
import { db } from '../config/firebase';
import { useAuth } from '../context/AuthContext';
import { COLORS, RADIUS, SHADOW } from '../config/theme';

export default function PublishTaskScreen({ navigation }) {
  const { user, userProfile } = useAuth();
  const [title,       setTitle]       = useState('');
  const [description, setDescription] = useState('');
  const [deadline,    setDeadline]    = useState('');
  const [rules,       setRules]       = useState('');
  const [loading,     setLoading]     = useState(false);

  const handlePublish = async () => {
    if (!title.trim() || !description.trim()) {
      Alert.alert('Missing Fields', 'Task title and description are required.');
      return;
    }

    Alert.alert(
      'Publish Task',
      'This will deactivate any current active task and publish this new one. Continue?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Publish', onPress: async () => {
            setLoading(true);
            try {
              // Deactivate all existing active tasks
              const activeQ = query(collection(db, 'tasks'), where('isActive', '==', true));
              const activeSnap = await getDocs(activeQ);
              const failedDeactivations = [];
              for (const d of activeSnap.docs) {
                try {
                  await updateDoc(doc(db, 'tasks', d.id), { isActive: false });
                } catch (deactivateErr) {
                  console.log('Task deactivation warning:', d.id, deactivateErr);
                  failedDeactivations.push(d.id);
                }
              }

              // Create new task
              const taskPayload = {
                title:       title.trim(),
                description: description.trim(),
                isActive:    true,
                createdAt:   new Date().toISOString(),
                createdBy:   user?.uid || null,
                createdByUsername: userProfile?.username || null,
              };

              if (deadline.trim()) taskPayload.deadline = deadline.trim();
              if (rules.trim()) taskPayload.rules = rules.trim();

              await addDoc(collection(db, 'tasks'), taskPayload);

              if (failedDeactivations.length > 0) {
                Alert.alert(
                  'Published with warning ⚠️',
                  'New task is published, but some old active tasks could not be deactivated due to permissions. Please review tasks in Firebase.'
                );
              } else {
                Alert.alert('Published! ✅', 'New task is now live on the home page.');
              }
              navigation.goBack();
            } catch (err) {
              console.log('Publish error:', err);
              let message = 'Failed to publish task. Try again.';
              if (err?.code === 'permission-denied') {
                message = 'Permission denied in Firestore rules for writing tasks.';
              } else if (err?.code === 'failed-precondition') {
                message = 'Firestore index/precondition issue. Please check Firebase console error details.';
              } else if (err?.message) {
                message = err.message;
              }
              Alert.alert('Error', message);
            } finally {
              setLoading(false);
            }
          },
        },
      ]
    );
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView style={styles.root} contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">

        <View style={styles.infoBox}>
          <Text style={styles.infoText}>
            📢 The task you publish here will appear on the home page and be visible to all makatib.
          </Text>
        </View>

        <Text style={styles.label}>Task Title *</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. Memorize Surah Al-Fatiha with Tafseer"
          placeholderTextColor={COLORS.gray}
          value={title}
          onChangeText={setTitle}
        />

        <Text style={styles.label}>Description *</Text>
        <TextInput
          style={[styles.input, styles.textArea]}
          multiline
          numberOfLines={5}
          placeholder="Describe the task in detail. What should each maktab do? What is expected?"
          placeholderTextColor={COLORS.gray}
          value={description}
          onChangeText={setDescription}
          textAlignVertical="top"
        />

        <Text style={styles.label}>Deadline (optional)</Text>
        <TextInput
          style={styles.input}
          placeholder="e.g. 2024-12-31 or Friday 5 PM"
          placeholderTextColor={COLORS.gray}
          value={deadline}
          onChangeText={setDeadline}
        />

        <Text style={styles.label}>Rules & Instructions (optional)</Text>
        <TextInput
          style={[styles.input, styles.textArea]}
          multiline
          numberOfLines={4}
          placeholder="Any specific rules, format requirements, or guidelines..."
          placeholderTextColor={COLORS.gray}
          value={rules}
          onChangeText={setRules}
          textAlignVertical="top"
        />

        <TouchableOpacity
          style={[styles.publishBtn, loading && { opacity: 0.7 }]}
          onPress={handlePublish}
          disabled={loading}
          activeOpacity={0.85}
        >
          {loading
            ? <ActivityIndicator color={COLORS.primary} />
            : <Text style={styles.publishBtnText}>📢 Publish Task</Text>
          }
        </TouchableOpacity>

      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root:   { flex: 1, backgroundColor: COLORS.offWhite },
  scroll: { padding: 20, paddingBottom: 40 },

  infoBox: {
    backgroundColor: COLORS.lightGreen, borderRadius: RADIUS.md,
    padding: 14, marginBottom: 20, borderLeftWidth: 4, borderLeftColor: COLORS.primary,
  },
  infoText: { fontSize: 13, color: COLORS.darkGray, lineHeight: 20 },

  label: { fontSize: 13, fontWeight: '700', color: COLORS.darkGray, marginBottom: 6, marginTop: 14 },
  input: {
    backgroundColor: COLORS.card, borderRadius: RADIUS.sm,
    borderWidth: 1.5, borderColor: COLORS.lightGray,
    paddingHorizontal: 14, paddingVertical: 12,
    fontSize: 14, color: COLORS.text,
  },
  textArea: { minHeight: 100, textAlignVertical: 'top' },

  publishBtn: {
    backgroundColor: COLORS.accent, borderRadius: RADIUS.lg,
    paddingVertical: 16, alignItems: 'center', marginTop: 28, ...SHADOW,
  },
  publishBtnText: { fontSize: 16, fontWeight: 'bold', color: COLORS.primary },
});
