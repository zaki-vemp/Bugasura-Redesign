import React, { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  formatIssueTypeLabel,
  formatSeverityLabel,
  ISSUE_SEVERITIES,
  ISSUE_TYPES,
  validateIssueInput,
} from '../lib/utils';
import { Avatar, ErrorBanner } from '../components/UiPrimitives';
import { COLORS, RADII } from '../theme/tokens';

export function CreateIssueScreen({
  defaultStatus,
  onClose,
}: {
  defaultStatus?: string;
  onClose: () => void;
}) {
  const { statuses, sprints, members, currentUser, createIssue } = useWorkspace();

  const [summary, setSummary] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState(defaultStatus || statuses[0]?.name || 'New');
  const [severity, setSeverity] = useState<string>('MEDIUM');
  const [issueType, setIssueType] = useState<string>('BUG');
  const [sprintId, setSprintId] = useState<number>(
    sprints.find((s) => s.sprint_status === 'IN PROGRESS')?.sprint_id ||
      sprints[0]?.sprint_id ||
      0
  );
  const [tags, setTags] = useState('');
  const [assigneeIds, setAssigneeIds] = useState<number[]>([]);
  const [assigneeSearch, setAssigneeSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedSet = useMemo(() => new Set(assigneeIds), [assigneeIds]);

  const selfMember = useMemo(() => {
    if (!currentUser) return null;
    const email = (currentUser.email_id || '').trim().toLowerCase();
    return (
      members.find((m) => Number(m.user_id) === Number(currentUser.user_id)) ||
      (email ? members.find((m) => (m.email_id || '').trim().toLowerCase() === email) : null) ||
      null
    );
  }, [currentUser, members]);

  const filteredMembers = useMemo(() => {
    const q = assigneeSearch.trim().toLowerCase();
    return [...members].filter(
      (m) => !q || `${m.name || ''} ${m.email_id || ''}`.toLowerCase().includes(q)
    );
  }, [members, assigneeSearch]);

  const toggleAssignee = (userId: number) => {
    const id = Number(userId);
    setAssigneeIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSubmit = async () => {
    if (!sprintId) {
      setError('Create or select a sprint before adding an issue.');
      return;
    }
    const validationErr = validateIssueInput({ summary, tags });
    if (validationErr) {
      setError(validationErr);
      return;
    }
    setSaving(true);
    setError(null);
    const err = await createIssue({
      summary: summary.trim(),
      description: description.trim(),
      status,
      severity,
      issue_type: issueType,
      sprint_id: sprintId,
      tags: tags.trim(),
      assignee_ids: assigneeIds,
    });
    setSaving(false);
    if (err) setError(err);
    else onClose();
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.header}>
          <Text style={styles.title}>Create issue</Text>
          <TouchableOpacity style={styles.closeBtn} onPress={onClose} accessibilityLabel="Close">
            <Ionicons name="close" size={24} color={COLORS.text} />
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}

          <View style={styles.field}>
            <Text style={styles.label}>Summary *</Text>
            <TextInput
              value={summary}
              onChangeText={setSummary}
              placeholder="Short, clear title for the bug or task"
              placeholderTextColor={COLORS.textSubtle}
              style={styles.input}
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Description</Text>
            <TextInput
              value={description}
              onChangeText={setDescription}
              multiline
              textAlignVertical="top"
              placeholder="Steps to reproduce, expected vs. actual..."
              placeholderTextColor={COLORS.textSubtle}
              style={styles.textArea}
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Issue Type</Text>
            <View style={styles.chipWrap}>
              {ISSUE_TYPES.map((t) => (
                <TouchableOpacity
                  key={t}
                  style={[styles.chip, issueType === t && styles.chipActive]}
                  onPress={() => setIssueType(t)}
                >
                  <Text style={[styles.chipText, issueType === t && styles.chipTextActive]}>
                    {formatIssueTypeLabel(t)}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Severity</Text>
            <View style={styles.chipWrap}>
              {ISSUE_SEVERITIES.map((sev) => (
                <TouchableOpacity
                  key={sev}
                  style={[styles.chip, severity === sev && styles.chipActive]}
                  onPress={() => setSeverity(sev)}
                >
                  <Text style={[styles.chipText, severity === sev && styles.chipTextActive]}>
                    {formatSeverityLabel(sev)}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Status</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {statuses.map((s) => (
                <TouchableOpacity
                  key={s.name}
                  style={[styles.chip, status === s.name && styles.chipActive]}
                  onPress={() => setStatus(s.name)}
                >
                  <Text style={[styles.chipText, status === s.name && styles.chipTextActive]}>
                    {s.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>

          {sprints.length > 0 ? (
            <View style={styles.field}>
              <Text style={styles.label}>Sprint</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                {sprints.map((sp) => (
                  <TouchableOpacity
                    key={sp.sprint_id}
                    style={[styles.chip, sprintId === sp.sprint_id && styles.chipActive]}
                    onPress={() => setSprintId(sp.sprint_id)}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        sprintId === sp.sprint_id && styles.chipTextActive,
                      ]}
                    >
                      {sp.sprint_name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
          ) : null}

          {/* Assignee Picker */}
          <View style={styles.field}>
            <View style={styles.assigneeHeader}>
              <Text style={styles.label}>Assignees ({assigneeIds.length})</Text>
              <View style={styles.assigneeQuickRow}>
                {selfMember && !selectedSet.has(Number(selfMember.user_id)) ? (
                  <TouchableOpacity onPress={() => toggleAssignee(selfMember.user_id)}>
                    <Text style={styles.quickLink}>Assign to me</Text>
                  </TouchableOpacity>
                ) : null}
                {assigneeIds.length > 0 ? (
                  <TouchableOpacity onPress={() => setAssigneeIds([])}>
                    <Text style={styles.clearLink}>Clear</Text>
                  </TouchableOpacity>
                ) : null}
              </View>
            </View>

            {members.length > 5 ? (
              <TextInput
                value={assigneeSearch}
                onChangeText={setAssigneeSearch}
                placeholder="Find member..."
                placeholderTextColor={COLORS.textSubtle}
                style={styles.input}
              />
            ) : null}

            <View style={styles.memberBox}>
              {filteredMembers.map((member) => {
                const isOn = selectedSet.has(Number(member.user_id));
                return (
                  <TouchableOpacity
                    key={member.user_id}
                    style={[styles.memberRow, isOn && styles.memberRowActive]}
                    onPress={() => toggleAssignee(member.user_id)}
                  >
                    <View style={styles.memberLeft}>
                      <Avatar name={member.name} email={member.email_id} size={26} />
                      <Text style={styles.memberName} numberOfLines={1}>
                        {member.name || member.email_id}
                      </Text>
                    </View>
                    {isOn ? <Ionicons name="checkmark" size={18} color={COLORS.primary} /> : null}
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Tags (comma-separated, up to 5)</Text>
            <TextInput
              value={tags}
              onChangeText={setTags}
              placeholder="e.g. Checkout, iOS, Safari"
              placeholderTextColor={COLORS.textSubtle}
              style={styles.input}
            />
          </View>
        </ScrollView>

        <View style={styles.footer}>
          <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.submitBtn, saving && { opacity: 0.6 }]}
            disabled={saving}
            onPress={handleSubmit}
          >
            <Text style={styles.submitText}>{saving ? 'Creating...' : 'Create issue'}</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  flex: { flex: 1 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  title: { fontSize: 17, fontWeight: '700', color: COLORS.text },
  closeBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  body: { padding: 16, gap: 16, paddingBottom: 32 },
  field: { gap: 8 },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
  input: {
    minHeight: 44,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.borderInput,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: COLORS.text,
  },
  textArea: {
    minHeight: 96,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.borderInput,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: COLORS.text,
  },
  chipRow: { gap: 8 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.bgSurface,
  },
  chipActive: { borderColor: COLORS.primary, backgroundColor: COLORS.primarySoft },
  chipText: { fontSize: 13, fontWeight: '500', color: COLORS.textSecondary },
  chipTextActive: { color: COLORS.primary, fontWeight: '600' },
  assigneeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  assigneeQuickRow: { flexDirection: 'row', gap: 14 },
  quickLink: { fontSize: 12, fontWeight: '600', color: COLORS.primary },
  clearLink: { fontSize: 12, fontWeight: '600', color: COLORS.textMuted },
  memberBox: {
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.bgSurface,
    padding: 6,
    gap: 4,
  },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 42,
    paddingHorizontal: 10,
    borderRadius: RADII.sm,
  },
  memberRowActive: { backgroundColor: COLORS.primarySoft },
  memberLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  memberName: { fontSize: 14, fontWeight: '500', color: COLORS.text, flex: 1 },
  footer: {
    flexDirection: 'row',
    gap: 10,
    padding: 14,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
    backgroundColor: COLORS.bg,
  },
  cancelBtn: {
    minHeight: 46,
    paddingHorizontal: 18,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.borderInput,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: { fontSize: 14, fontWeight: '600', color: COLORS.textSecondary },
  submitBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: RADII.md,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitText: { fontSize: 15, fontWeight: '600', color: '#FFFFFF' },
});
