import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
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
import type {
  BugasuraAttachment,
  BugasuraComment,
  BugasuraIssue,
  BugasuraUser,
} from '../types/bugasura';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  formatIssueTypeLabel,
  formatSeverityLabel,
  formatShortDate,
  isDeletedComment,
  isSystemComment,
  ISSUE_SEVERITIES,
  ISSUE_TYPES,
  stripHtmlSafely,
} from '../lib/utils';
import { AttachmentViewer } from '../components/AttachmentViewer';
import { Avatar, ErrorBanner, IssueTypeIcon } from '../components/UiPrimitives';
import { COLORS, RADII } from '../theme/tokens';

export function IssueDetailScreen({
  issue,
  onClose,
}: {
  issue: BugasuraIssue;
  onClose: () => void;
}) {
  const {
    statuses,
    sprints,
    members,
    updateIssue,
    deleteIssue,
    fetchIssueMeta,
    addAssignee,
    removeAssignee,
    addIssueComment,
    updateIssueComment,
    deleteIssueComment,
    deleteAttachment,
  } = useWorkspace();

  const [summary, setSummary] = useState(issue.summary);
  const [description, setDescription] = useState(stripHtmlSafely(issue.description));
  const [tags, setTags] = useState(issue.tags || '');
  const [comments, setComments] = useState<BugasuraComment[]>([]);
  const [attachments, setAttachments] = useState<BugasuraAttachment[]>([]);
  const [assignees, setAssignees] = useState<BugasuraUser[]>(issue.assignees || []);
  const [assigneeSearch, setAssigneeSearch] = useState('');
  const [newComment, setNewComment] = useState('');
  const [isPublic, setIsPublic] = useState(true);
  const [showSystem, setShowSystem] = useState(false);
  const [editingCommentId, setEditingCommentId] = useState<number | null>(null);
  const [editingCommentText, setEditingCommentText] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadMeta = useCallback(async () => {
    const meta = await fetchIssueMeta(issue.issue_key);
    setComments(meta.comments);
    setAttachments(meta.attachments);
    if (meta.assignees.length > 0 || (issue.assignees || []).length === 0) {
      setAssignees(meta.assignees);
    }
  }, [fetchIssueMeta, issue.issue_key, issue.assignees]);

  useEffect(() => {
    void loadMeta();
  }, [loadMeta]);

  const handlePatch = async (patch: Partial<BugasuraIssue>) => {
    setSaving(true);
    setError(null);
    const err = await updateIssue(issue, patch);
    setSaving(false);
    if (err) setError(err);
  };

  const handleDelete = () => {
    Alert.alert('Delete issue?', `Move ${issue.issue_id} to trash?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          const err = await deleteIssue(issue.issue_key);
          if (err) setError(err);
          else onClose();
        },
      },
    ]);
  };

  const assignedIds = useMemo(() => new Set(assignees.map((a) => Number(a.user_id))), [assignees]);

  const filteredMembers = useMemo(() => {
    const q = assigneeSearch.trim().toLowerCase();
    return [...members]
      .filter((m) => !q || `${m.name || ''} ${m.email_id || ''}`.toLowerCase().includes(q))
      .sort((a, b) => {
        const aOn = assignedIds.has(Number(a.user_id)) ? 0 : 1;
        const bOn = assignedIds.has(Number(b.user_id)) ? 0 : 1;
        if (aOn !== bOn) return aOn - bOn;
        return (a.name || a.email_id || '').localeCompare(b.name || b.email_id || '');
      });
  }, [members, assigneeSearch, assignedIds]);

  const toggleAssignee = async (member: BugasuraUser) => {
    const isOn = assignedIds.has(Number(member.user_id));
    setError(null);
    const err = isOn
      ? await removeAssignee(issue.issue_key, member.user_id)
      : await addAssignee(issue.issue_key, member.user_id);
    if (err) {
      setError(err);
      return;
    }
    setAssignees((prev) =>
      isOn ? prev.filter((a) => Number(a.user_id) !== Number(member.user_id)) : [...prev, member]
    );
  };

  const handlePostComment = async () => {
    if (!newComment.trim()) return;
    setSaving(true);
    const err = await addIssueComment(issue.issue_key, newComment.trim(), isPublic);
    setSaving(false);
    if (err) setError(err);
    else {
      setNewComment('');
      await loadMeta();
    }
  };

  const handleSaveCommentEdit = async (commentId: number) => {
    if (!editingCommentText.trim()) return;
    const err = await updateIssueComment(issue.issue_key, commentId, editingCommentText.trim());
    if (err) setError(err);
    else {
      setEditingCommentId(null);
      setEditingCommentText('');
      await loadMeta();
    }
  };

  const handleDeleteComment = async (commentId: number) => {
    const err = await deleteIssueComment(issue.issue_key, commentId);
    if (err) setError(err);
    else await loadMeta();
  };

  const visibleComments = showSystem ? comments : comments.filter((c) => !isSystemComment(c));
  const statusOptions = statuses.map((s) => s.name);
  if (!statusOptions.includes(issue.status)) statusOptions.unshift(issue.status);

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Top bar */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <IssueTypeIcon type={issue.issue_type} />
            <Text style={styles.headerKey}>{issue.issue_id || `#${issue.issue_key}`}</Text>
            {saving ? <Text style={styles.savingTag}>Saving...</Text> : null}
          </View>
          <View style={styles.headerActions}>
            <TouchableOpacity style={styles.iconBtn} onPress={handleDelete} accessibilityLabel="Delete issue">
              <Ionicons name="trash-outline" size={20} color={COLORS.dangerText} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.iconBtn} onPress={onClose} accessibilityLabel="Close issue">
              <Ionicons name="close" size={24} color={COLORS.text} />
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}

          {/* Summary */}
          <TextInput
            value={summary}
            onChangeText={setSummary}
            onBlur={() => {
              if (summary.trim().length >= 5 && summary.trim() !== issue.summary) {
                void handlePatch({ summary: summary.trim() });
              }
            }}
            multiline
            style={styles.summaryInput}
          />

          {/* Status picker row */}
          <View style={styles.section}>
            <Text style={styles.label}>Status</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
              {statusOptions.map((name) => {
                const active = issue.status.toLowerCase() === name.toLowerCase();
                return (
                  <TouchableOpacity
                    key={name}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => handlePatch({ status: name })}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>{name}</Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>

          {/* Severity & Type */}
          <View style={styles.section}>
            <Text style={styles.label}>Severity</Text>
            <View style={styles.chipWrap}>
              {ISSUE_SEVERITIES.map((sev) => {
                const active = (issue.severity || 'MEDIUM').toUpperCase() === sev;
                return (
                  <TouchableOpacity
                    key={sev}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => handlePatch({ severity: sev })}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {formatSeverityLabel(sev)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.label}>Type</Text>
            <View style={styles.chipWrap}>
              {ISSUE_TYPES.map((t) => {
                const active = (issue.issue_type || 'BUG').toUpperCase() === t;
                return (
                  <TouchableOpacity
                    key={t}
                    style={[styles.chip, active && styles.chipActive]}
                    onPress={() => handlePatch({ issue_type: t })}
                  >
                    <Text style={[styles.chipText, active && styles.chipTextActive]}>
                      {formatIssueTypeLabel(t)}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Sprint */}
          {sprints.length > 0 ? (
            <View style={styles.section}>
              <Text style={styles.label}>Sprint</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                {sprints.map((sp) => {
                  const active = Number(issue.sprint_id) === Number(sp.sprint_id);
                  return (
                    <TouchableOpacity
                      key={sp.sprint_id}
                      style={[styles.chip, active && styles.chipActive]}
                      onPress={() => handlePatch({ sprint_id: sp.sprint_id })}
                    >
                      <Text style={[styles.chipText, active && styles.chipTextActive]}>
                        {sp.sprint_name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>
          ) : null}

          {/* Description */}
          <View style={styles.section}>
            <Text style={styles.label}>Description</Text>
            <TextInput
              value={description}
              onChangeText={setDescription}
              multiline
              textAlignVertical="top"
              placeholder="Add steps to reproduce or context..."
              placeholderTextColor={COLORS.textSubtle}
              style={styles.textArea}
            />
            <TouchableOpacity
              style={styles.inlineSaveBtn}
              onPress={() => handlePatch({ description: description.trim() })}
            >
              <Text style={styles.inlineSaveText}>Save description</Text>
            </TouchableOpacity>
          </View>

          {/* Attachments (Images + Playable Videos) */}
          <AttachmentViewer
            attachments={attachments}
            onDelete={async (fileName) => {
              const err = await deleteAttachment(issue.issue_key, fileName);
              if (err) setError(err);
              else setAttachments((prev) => prev.filter((a) => a.file_name !== fileName));
            }}
          />

          {/* Tags */}
          <View style={styles.section}>
            <Text style={styles.label}>Tags (comma-separated)</Text>
            <TextInput
              value={tags}
              onChangeText={setTags}
              onBlur={() => {
                if (tags.trim() !== (issue.tags || '').trim()) {
                  void handlePatch({ tags: tags.trim() });
                }
              }}
              placeholder="Checkout, iOS, Safari"
              placeholderTextColor={COLORS.textSubtle}
              style={styles.input}
            />
          </View>

          {/* Assignees */}
          <View style={styles.section}>
            <Text style={styles.label}>Assignees ({assignees.length})</Text>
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
                const isOn = assignedIds.has(Number(member.user_id));
                return (
                  <TouchableOpacity
                    key={member.user_id}
                    style={[styles.memberRow, isOn && styles.memberRowActive]}
                    onPress={() => toggleAssignee(member)}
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

          {/* Comments */}
          <View style={styles.section}>
            <View style={styles.commentsHeader}>
              <Text style={styles.label}>Comments ({visibleComments.length})</Text>
              <TouchableOpacity onPress={() => setShowSystem((s) => !s)}>
                <Text style={styles.toggleLink}>
                  {showSystem ? 'Hide activity' : 'Show activity'}
                </Text>
              </TouchableOpacity>
            </View>

            <TextInput
              value={newComment}
              onChangeText={setNewComment}
              multiline
              placeholder="Write a comment..."
              placeholderTextColor={COLORS.textSubtle}
              style={[styles.textArea, { minHeight: 72 }]}
            />
            <View style={styles.commentComposerRow}>
              <TouchableOpacity
                style={styles.publicToggle}
                onPress={() => setIsPublic((p) => !p)}
              >
                <Ionicons
                  name={isPublic ? 'checkbox' : 'square-outline'}
                  size={18}
                  color={COLORS.primary}
                />
                <Text style={styles.publicText}>Public comment</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.postBtn, !newComment.trim() && { opacity: 0.5 }]}
                disabled={!newComment.trim() || saving}
                onPress={handlePostComment}
              >
                <Text style={styles.postBtnText}>Post</Text>
              </TouchableOpacity>
            </View>

            {visibleComments.map((c) => {
              const isSys = isSystemComment(c);
              const isDel = isDeletedComment(c);
              const plain = stripHtmlSafely(c.comment);
              const editing = editingCommentId === c.comment_id;
              return (
                <View key={c.comment_id} style={styles.commentCard}>
                  <View style={styles.commentTop}>
                    <Avatar name={c.creator_name || 'Member'} size={24} />
                    <Text style={styles.commentAuthor}>{c.creator_name || 'Member'}</Text>
                    <Text style={styles.commentDate}>
                      {formatShortDate(c.created_date || c.created_dt)}
                    </Text>
                  </View>
                  {editing ? (
                    <View style={{ gap: 8 }}>
                      <TextInput
                        value={editingCommentText}
                        onChangeText={setEditingCommentText}
                        multiline
                        style={styles.input}
                      />
                      <View style={styles.commentEditRow}>
                        <TouchableOpacity
                          style={styles.postBtn}
                          onPress={() => handleSaveCommentEdit(c.comment_id)}
                        >
                          <Text style={styles.postBtnText}>Save</Text>
                        </TouchableOpacity>
                        <TouchableOpacity onPress={() => setEditingCommentId(null)}>
                          <Text style={styles.cancelLink}>Cancel</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  ) : (
                    <Text style={[styles.commentBody, (isSys || isDel) && styles.commentMuted]}>
                      {plain}
                    </Text>
                  )}
                  {!isSys && !isDel && !editing ? (
                    <View style={styles.commentActions}>
                      <TouchableOpacity
                        onPress={() => {
                          setEditingCommentId(c.comment_id);
                          setEditingCommentText(plain);
                        }}
                      >
                        <Text style={styles.actionLink}>Edit</Text>
                      </TouchableOpacity>
                      <TouchableOpacity onPress={() => handleDeleteComment(c.comment_id)}>
                        <Text style={[styles.actionLink, { color: COLORS.dangerText }]}>Delete</Text>
                      </TouchableOpacity>
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        </ScrollView>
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
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  headerLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  headerKey: { fontSize: 14, fontWeight: '700', color: COLORS.text },
  savingTag: { fontSize: 12, color: COLORS.textMuted },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  body: { padding: 16, gap: 18, paddingBottom: 40 },
  summaryInput: {
    fontSize: 19,
    fontWeight: '700',
    color: COLORS.text,
    lineHeight: 26,
    padding: 0,
  },
  section: { gap: 8 },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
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
  input: {
    minHeight: 42,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.borderInput,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    color: COLORS.text,
    backgroundColor: COLORS.bg,
  },
  textArea: {
    minHeight: 110,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.borderInput,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.text,
    backgroundColor: COLORS.bg,
  },
  inlineSaveBtn: {
    alignSelf: 'flex-end',
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADII.sm,
  },
  inlineSaveText: { fontSize: 12, fontWeight: '600', color: COLORS.primary },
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
  commentsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  toggleLink: { fontSize: 12, fontWeight: '600', color: COLORS.primary },
  commentComposerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  publicToggle: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36 },
  publicText: { fontSize: 13, color: COLORS.textSecondary },
  postBtn: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: RADII.md,
    minHeight: 38,
    justifyContent: 'center',
  },
  postBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  commentCard: {
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    backgroundColor: COLORS.bgSurface,
    padding: 12,
    gap: 6,
  },
  commentTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  commentAuthor: { fontSize: 13, fontWeight: '600', color: COLORS.text },
  commentDate: { fontSize: 11, color: COLORS.textMuted },
  commentBody: { fontSize: 14, color: COLORS.text, lineHeight: 20 },
  commentMuted: { fontStyle: 'italic', color: COLORS.textMuted },
  commentActions: { flexDirection: 'row', gap: 16, marginTop: 4 },
  actionLink: { fontSize: 12, fontWeight: '600', color: COLORS.textMuted },
  commentEditRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  cancelLink: { fontSize: 13, color: COLORS.textSecondary, fontWeight: '500' },
});
