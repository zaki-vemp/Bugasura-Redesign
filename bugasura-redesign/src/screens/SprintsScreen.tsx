import React, { useState } from 'react';
import {
  FlatList,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { SprintStatus } from '../types/bugasura';
import { useWorkspace } from '../context/WorkspaceContext';
import { formatShortDate } from '../lib/utils';
import { EmptyState, ErrorBanner } from '../components/UiPrimitives';
import { COLORS, RADII } from '../theme/tokens';

const SPRINT_STATUSES: SprintStatus[] = ['SCHEDULED', 'IN PROGRESS', 'COMPLETED', 'CANCELLED'];

export function SprintsScreen({
  onOpenSprintOnBoard,
}: {
  onOpenSprintOnBoard: (sprintId: number) => void;
}) {
  const { sprints, issues, createSprint, updateSprint } = useWorkspace();
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(
    new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10)
  );
  const [status, setStatus] = useState<SprintStatus>('SCHEDULED');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleCreate = async () => {
    if (name.trim().length < 5) {
      setError('Sprint name must be at least 5 characters.');
      return;
    }
    setSaving(true);
    const err = await createSprint({
      sprint_name: name.trim(),
      start_date: startDate,
      end_date: endDate,
      sprint_status: status,
    });
    setSaving(false);
    if (err) setError(err);
    else {
      setName('');
      setModalOpen(false);
    }
  };

  return (
    <View style={styles.root}>
      <View style={styles.topRow}>
        <Text style={styles.heading}>Sprints ({sprints.length})</Text>
        <TouchableOpacity style={styles.newBtn} onPress={() => setModalOpen(true)}>
          <Ionicons name="add" size={16} color="#FFFFFF" />
          <Text style={styles.newBtnText}>New sprint</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        data={sprints}
        keyExtractor={(s) => String(s.sprint_id)}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <EmptyState
            title="No sprints yet"
            subtitle="Create your first sprint to organize issues into iterations."
            actionLabel="Create sprint"
            onAction={() => setModalOpen(true)}
          />
        }
        renderItem={({ item }) => {
          const sprintIssues = issues.filter((i) => Number(i.sprint_id) === Number(item.sprint_id));
          const doneCount = sprintIssues.filter((i) =>
            ['fixed', 'closed', 'resolved', 'done', 'verified'].includes(
              (i.status || '').toLowerCase()
            )
          ).length;
          const pct = sprintIssues.length > 0 ? Math.round((doneCount / sprintIssues.length) * 100) : 0;

          return (
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <Text style={styles.sprintName}>{item.sprint_name}</Text>
                <Text
                  style={[
                    styles.statusLabel,
                    item.sprint_status === 'IN PROGRESS' && { color: COLORS.primary },
                    item.sprint_status === 'COMPLETED' && { color: COLORS.success },
                  ]}
                >
                  {item.sprint_status}
                </Text>
              </View>

              <Text style={styles.meta}>
                {formatShortDate(item.start_date)} — {formatShortDate(item.end_date)} ·{' '}
                {sprintIssues.length} issues · {pct}% resolved
              </Text>

              <View style={styles.progressTrack}>
                <View style={[styles.progressFill, { width: `${pct}%` }]} />
              </View>

              <View style={styles.actions}>
                {item.sprint_status === 'SCHEDULED' ? (
                  <TouchableOpacity
                    style={styles.secondaryBtn}
                    onPress={() => updateSprint(item.sprint_id, { sprint_status: 'IN PROGRESS' })}
                  >
                    <Text style={styles.secondaryText}>Start sprint</Text>
                  </TouchableOpacity>
                ) : null}
                {item.sprint_status === 'IN PROGRESS' ? (
                  <TouchableOpacity
                    style={styles.secondaryBtn}
                    onPress={() => updateSprint(item.sprint_id, { sprint_status: 'COMPLETED' })}
                  >
                    <Text style={[styles.secondaryText, { color: COLORS.success }]}>Complete</Text>
                  </TouchableOpacity>
                ) : null}
                <TouchableOpacity
                  style={styles.boardBtn}
                  onPress={() => onOpenSprintOnBoard(item.sprint_id)}
                >
                  <Ionicons name="albums-outline" size={14} color={COLORS.primary} />
                  <Text style={styles.boardBtnText}>Open board</Text>
                </TouchableOpacity>
              </View>
            </View>
          );
        }}
      />

      <Modal
        visible={modalOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setModalOpen(false)}
      >
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Create sprint</Text>
              <TouchableOpacity onPress={() => setModalOpen(false)} hitSlop={8}>
                <Ionicons name="close" size={22} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>

            {error ? <ErrorBanner message={error} onDismiss={() => setError(null)} /> : null}

            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Sprint name (e.g. Sprint 16 · Checkout)"
              placeholderTextColor={COLORS.textSubtle}
              style={styles.input}
            />

            <View style={styles.dateRow}>
              <TextInput
                value={startDate}
                onChangeText={setStartDate}
                placeholder="YYYY-MM-DD"
                style={[styles.input, { flex: 1 }]}
              />
              <TextInput
                value={endDate}
                onChangeText={setEndDate}
                placeholder="YYYY-MM-DD"
                style={[styles.input, { flex: 1 }]}
              />
            </View>

            <View style={styles.chipWrap}>
              {SPRINT_STATUSES.map((s) => (
                <TouchableOpacity
                  key={s}
                  style={[styles.chip, status === s && styles.chipActive]}
                  onPress={() => setStatus(s)}
                >
                  <Text style={[styles.chipText, status === s && styles.chipTextActive]}>{s}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <TouchableOpacity
              style={[styles.primaryBtn, saving && { opacity: 0.6 }]}
              disabled={saving}
              onPress={handleCreate}
            >
              <Text style={styles.primaryBtnText}>{saving ? 'Creating...' : 'Create sprint'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bgSurface },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: COLORS.bg,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  heading: { fontSize: 16, fontWeight: '700', color: COLORS.text },
  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.primary,
    paddingHorizontal: 12,
    minHeight: 38,
    borderRadius: RADII.md,
  },
  newBtnText: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
  listContent: { padding: 12, gap: 10 },
  card: {
    backgroundColor: COLORS.bg,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    gap: 10,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  sprintName: { flex: 1, fontSize: 15, fontWeight: '700', color: COLORS.text },
  statusLabel: { fontSize: 11, fontWeight: '700', color: COLORS.textMuted },
  meta: { fontSize: 12, color: COLORS.textMuted },
  progressTrack: { height: 6, borderRadius: 3, backgroundColor: COLORS.bgSubtle, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: COLORS.success, borderRadius: 3 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 2 },
  secondaryBtn: {
    minHeight: 38,
    paddingHorizontal: 12,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.borderInput,
    justifyContent: 'center',
  },
  secondaryText: { fontSize: 12, fontWeight: '600', color: COLORS.text },
  boardBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 38,
    paddingHorizontal: 12,
    borderRadius: RADII.md,
    backgroundColor: COLORS.primarySoft,
  },
  boardBtnText: { fontSize: 12, fontWeight: '600', color: COLORS.primary },
  backdrop: { flex: 1, backgroundColor: COLORS.overlay, justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: COLORS.bg,
    borderTopLeftRadius: RADII.xl,
    borderTopRightRadius: RADII.xl,
    padding: 20,
    gap: 12,
  },
  sheetHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sheetTitle: { fontSize: 16, fontWeight: '700', color: COLORS.text },
  input: {
    minHeight: 44,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.borderInput,
    paddingHorizontal: 12,
    fontSize: 14,
    color: COLORS.text,
  },
  dateRow: { flexDirection: 'row', gap: 10 },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 34,
    justifyContent: 'center',
    paddingHorizontal: 10,
    borderRadius: RADII.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.bgSurface,
  },
  chipActive: { borderColor: COLORS.primary, backgroundColor: COLORS.primarySoft },
  chipText: { fontSize: 11, fontWeight: '600', color: COLORS.textSecondary },
  chipTextActive: { color: COLORS.primary },
  primaryBtn: {
    minHeight: 46,
    borderRadius: RADII.md,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  primaryBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
});
