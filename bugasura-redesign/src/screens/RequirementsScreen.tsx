import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  FlatList,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { BugasuraComment, BugasuraRequirement } from '../types/bugasura';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  buildCommentTree,
  formatSeverityLabel,
  formatShortDate,
  stripHtmlSafely,
} from '../lib/utils';
import { Avatar, EmptyState, ErrorBanner } from '../components/UiPrimitives';
import { COLORS, RADII } from '../theme/tokens';

export function RequirementsScreen() {
  const {
    requirements,
    fetchRequirementComments,
    updateRequirement,
    deleteRequirement,
    addRequirementComment,
  } = useWorkspace();

  const [selected, setSelected] = useState<BugasuraRequirement | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDetails, setEditDetails] = useState('');
  const [comments, setComments] = useState<BugasuraComment[]>([]);
  const [newComment, setNewComment] = useState('');
  const [replyToId, setReplyToId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const loadComments = useCallback(
    async (reqId: number) => {
      const list = await fetchRequirementComments(reqId);
      setComments(list);
    },
    [fetchRequirementComments]
  );

  useEffect(() => {
    if (selected) {
      setEditTitle(selected.title);
      setEditDetails(stripHtmlSafely(selected.details));
      void loadComments(selected.requirement_id);
    }
  }, [selected, loadComments]);

  const handleSave = async () => {
    if (!selected || !editTitle.trim()) return;
    setSaving(true);
    const err = await updateRequirement(selected, {
      title: editTitle.trim(),
      details: editDetails.trim(),
    });
    setSaving(false);
    if (err) setError(err);
  };

  const handleDelete = () => {
    if (!selected) return;
    Alert.alert('Delete requirement?', selected.title, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          const err = await deleteRequirement(selected);
          if (err) setError(err);
          else setSelected(null);
        },
      },
    ]);
  };

  const handlePostComment = async () => {
    if (!selected || !newComment.trim()) return;
    const err = await addRequirementComment(
      selected.requirement_id,
      newComment.trim(),
      replyToId
    );
    if (err) setError(err);
    else {
      setNewComment('');
      setReplyToId(null);
      await loadComments(selected.requirement_id);
    }
  };

  if (selected) {
    const tree = buildCommentTree(comments);
    return (
      <ScrollView style={styles.detailRoot} contentContainerStyle={styles.detailContent}>
        <View style={styles.detailNav}>
          <TouchableOpacity style={styles.backBtn} onPress={() => setSelected(null)}>
            <Ionicons name="arrow-back" size={18} color={COLORS.primary} />
            <Text style={styles.backText}>Requirements</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={handleDelete} hitSlop={10}>
            <Ionicons name="trash-outline" size={20} color={COLORS.dangerText} />
          </TouchableOpacity>
        </View>

        {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}

        <Text style={styles.reqKey}>
          REQ-{selected.requirement_id} · {selected.priority || 'P2'} ·{' '}
          {formatSeverityLabel(selected.severity)}
        </Text>

        <TextInput
          value={editTitle}
          onChangeText={setEditTitle}
          multiline
          style={styles.titleInput}
        />

        <Text style={styles.sectionLabel}>Specification details</Text>
        <TextInput
          value={editDetails}
          onChangeText={setEditDetails}
          multiline
          textAlignVertical="top"
          style={styles.textArea}
        />

        <TouchableOpacity
          style={[styles.saveBtn, saving && { opacity: 0.6 }]}
          disabled={saving}
          onPress={handleSave}
        >
          <Text style={styles.saveBtnText}>{saving ? 'Saving...' : 'Save changes'}</Text>
        </TouchableOpacity>

        <View style={styles.divider} />

        <Text style={styles.sectionLabel}>Comments ({comments.length})</Text>
        {replyToId ? (
          <View style={styles.replyBanner}>
            <Text style={styles.replyBannerText}>Replying to comment #{replyToId}</Text>
            <TouchableOpacity onPress={() => setReplyToId(null)}>
              <Text style={styles.replyCancel}>Cancel</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        <View style={styles.composerRow}>
          <TextInput
            value={newComment}
            onChangeText={setNewComment}
            placeholder={replyToId ? 'Write a reply...' : 'Add a comment...'}
            placeholderTextColor={COLORS.textSubtle}
            style={[styles.input, { flex: 1 }]}
          />
          <TouchableOpacity style={styles.postBtn} onPress={handlePostComment}>
            <Text style={styles.postBtnText}>Post</Text>
          </TouchableOpacity>
        </View>

        {tree.map((node) => (
          <View key={node.comment_id} style={styles.commentCard}>
            <View style={styles.commentHeader}>
              <Avatar name={node.creator_name || 'Member'} size={22} />
              <Text style={styles.commentAuthor}>{node.creator_name || 'Member'}</Text>
              <Text style={styles.commentDate}>
                {formatShortDate(node.created_dt || node.created_date)}
              </Text>
            </View>
            <Text style={styles.commentBody}>{stripHtmlSafely(node.comment)}</Text>
            <TouchableOpacity onPress={() => setReplyToId(node.comment_id)}>
              <Text style={styles.replyLink}>Reply</Text>
            </TouchableOpacity>

            {node.replies.map((reply) => (
              <View key={reply.comment_id} style={styles.replyCard}>
                <View style={styles.commentHeader}>
                  <Avatar name={reply.creator_name || 'Member'} size={20} />
                  <Text style={styles.commentAuthor}>{reply.creator_name || 'Member'}</Text>
                  <Text style={styles.commentDate}>
                    {formatShortDate(reply.created_dt || reply.created_date)}
                  </Text>
                </View>
                <Text style={styles.commentBody}>{stripHtmlSafely(reply.comment)}</Text>
              </View>
            ))}
          </View>
        ))}
      </ScrollView>
    );
  }

  return (
    <FlatList
      style={styles.root}
      data={requirements}
      keyExtractor={(r) => String(r.requirement_id)}
      contentContainerStyle={styles.listContent}
      ListEmptyComponent={
        <EmptyState
          title="No requirements found"
          subtitle="Project specifications and acceptance criteria will appear here."
        />
      }
      renderItem={({ item }) => (
        <TouchableOpacity style={styles.card} onPress={() => setSelected(item)}>
          <Text style={styles.reqKey}>
            REQ-{item.requirement_id} · {item.priority || 'P2'} ·{' '}
            {formatSeverityLabel(item.severity)}
          </Text>
          <Text style={styles.reqTitle}>{item.title}</Text>
          {item.details ? (
            <Text style={styles.reqSnippet} numberOfLines={2}>
              {stripHtmlSafely(item.details)}
            </Text>
          ) : null}
        </TouchableOpacity>
      )}
    />
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bgSurface },
  listContent: { padding: 12, gap: 10 },
  card: {
    backgroundColor: COLORS.bg,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    gap: 6,
  },
  reqKey: { fontSize: 12, fontWeight: '600', color: COLORS.textMuted },
  reqTitle: { fontSize: 15, fontWeight: '700', color: COLORS.text },
  reqSnippet: { fontSize: 13, color: COLORS.textSecondary, lineHeight: 18 },
  detailRoot: { flex: 1, backgroundColor: COLORS.bg },
  detailContent: { padding: 16, gap: 12, paddingBottom: 36 },
  detailNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  backBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40 },
  backText: { fontSize: 14, fontWeight: '600', color: COLORS.primary },
  titleInput: { fontSize: 19, fontWeight: '700', color: COLORS.text, lineHeight: 26 },
  sectionLabel: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
  textArea: {
    minHeight: 120,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.borderInput,
    padding: 12,
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.text,
  },
  saveBtn: {
    alignSelf: 'flex-end',
    backgroundColor: COLORS.primary,
    paddingHorizontal: 16,
    minHeight: 40,
    borderRadius: RADII.md,
    justifyContent: 'center',
  },
  saveBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  divider: { height: 1, backgroundColor: COLORS.borderLight, marginVertical: 4 },
  replyBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADII.sm,
  },
  replyBannerText: { fontSize: 12, fontWeight: '600', color: COLORS.primary },
  replyCancel: { fontSize: 12, fontWeight: '600', color: COLORS.textSecondary },
  composerRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  input: {
    minHeight: 42,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.borderInput,
    paddingHorizontal: 12,
    fontSize: 14,
    color: COLORS.text,
  },
  postBtn: {
    minHeight: 42,
    paddingHorizontal: 16,
    borderRadius: RADII.md,
    backgroundColor: COLORS.primary,
    justifyContent: 'center',
  },
  postBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  commentCard: {
    backgroundColor: COLORS.bgSurface,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    padding: 12,
    gap: 6,
  },
  commentHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  commentAuthor: { fontSize: 13, fontWeight: '600', color: COLORS.text },
  commentDate: { fontSize: 11, color: COLORS.textMuted },
  commentBody: { fontSize: 14, color: COLORS.text, lineHeight: 20 },
  replyLink: { fontSize: 12, fontWeight: '600', color: COLORS.primary, marginTop: 2 },
  replyCard: {
    marginTop: 8,
    marginLeft: 14,
    paddingLeft: 10,
    borderLeftWidth: 2,
    borderLeftColor: COLORS.border,
    gap: 4,
  },
});
