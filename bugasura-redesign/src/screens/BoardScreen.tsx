import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { BugasuraIssue, BugasuraStatus } from '../types/bugasura';
import { useWorkspace } from '../context/WorkspaceContext';
import {
  formatAssigneeSummary,
  formatIssueTypeLabel,
  formatSeverityLabel,
  isIssueAssignedToUser,
  ISSUE_SEVERITIES,
  ISSUE_TYPES,
  parseTags,
} from '../lib/utils';
import {
  Avatar,
  EmptyState,
  IssueTypeIcon,
  LoadingCenter,
  SeverityText,
} from '../components/UiPrimitives';
import { COLORS, RADII } from '../theme/tokens';

interface BoardScreenProps {
  onSelectIssue: (issue: BugasuraIssue) => void;
  onCreateIssue: (defaultStatus?: string) => void;
}

export function BoardScreen({ onSelectIssue, onCreateIssue }: BoardScreenProps) {
  const {
    statuses,
    issues,
    visibleIssues,
    sprints,
    members,
    currentUser,
    filters,
    patchFilters,
    setFilters,
    loadingProject,
    refreshProject,
    updateIssue,
  } = useWorkspace();

  const [selectedStatus, setSelectedStatus] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [statusPickerIssue, setStatusPickerIssue] = useState<BugasuraIssue | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const columns = useMemo<BugasuraStatus[]>(() => {
    const map = new Map<string, BugasuraStatus>();
    for (const s of statuses) map.set(s.name.toLowerCase(), s);
    for (const issue of visibleIssues) {
      const k = (issue.status || 'New').trim().toLowerCase();
      if (!map.has(k)) {
        map.set(k, { name: issue.status || 'New', type: 'custom', color: COLORS.textMuted, order: 99 });
      }
    }
    return Array.from(map.values());
  }, [statuses, visibleIssues]);

  const activeCol =
    columns.find(
      (c) => selectedStatus && c.name.toLowerCase() === selectedStatus.toLowerCase()
    ) ||
    columns[0] ||
    null;

  const colIssues = useMemo(
    () =>
      activeCol
        ? visibleIssues.filter(
            (i) => (i.status || 'New').trim().toLowerCase() === activeCol.name.trim().toLowerCase()
          )
        : [],
    [activeCol, visibleIssues]
  );

  const myCount = useMemo(
    () => issues.filter((i) => isIssueAssignedToUser(i, currentUser)).length,
    [issues, currentUser]
  );

  const activeFilterCount = [
    filters.sprintId !== 'all',
    filters.severity !== 'all',
    filters.issueType !== 'all',
    filters.assigneeId !== 'all' && filters.assigneeId !== 'me',
  ].filter(Boolean).length;

  const handleRefresh = async () => {
    setRefreshing(true);
    await refreshProject();
    setRefreshing(false);
  };

  if (loadingProject && issues.length === 0) {
    return <LoadingCenter label="Loading board..." />;
  }

  return (
    <View style={styles.root}>
      {/* Compact search & filter strip */}
      <View style={styles.toolbar}>
        <View style={styles.searchBox}>
          <Ionicons name="search" size={16} color={COLORS.textMuted} />
          <TextInput
            value={filters.search}
            onChangeText={(text) => patchFilters({ search: text })}
            placeholder="Search issues..."
            placeholderTextColor={COLORS.textSubtle}
            style={styles.searchInput}
          />
          {filters.search ? (
            <TouchableOpacity onPress={() => patchFilters({ search: '' })} hitSlop={8}>
              <Ionicons name="close-circle" size={16} color={COLORS.textSubtle} />
            </TouchableOpacity>
          ) : null}
        </View>

        <TouchableOpacity
          style={[
            styles.toolbarBtn,
            filters.assigneeId === 'me' && styles.toolbarBtnActive,
          ]}
          onPress={() =>
            patchFilters({ assigneeId: filters.assigneeId === 'me' ? 'all' : 'me' })
          }
        >
          <Ionicons
            name="person-outline"
            size={15}
            color={filters.assigneeId === 'me' ? COLORS.primary : COLORS.textSecondary}
          />
          <Text
            style={[
              styles.toolbarBtnText,
              filters.assigneeId === 'me' && styles.toolbarBtnTextActive,
            ]}
          >
            Mine ({myCount})
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.toolbarBtn, activeFilterCount > 0 && styles.toolbarBtnActive]}
          onPress={() => setFiltersOpen(true)}
          accessibilityLabel="Open filters"
        >
          <Ionicons
            name="options-outline"
            size={16}
            color={activeFilterCount > 0 ? COLORS.primary : COLORS.textSecondary}
          />
          {activeFilterCount > 0 ? (
            <Text style={styles.toolbarBtnTextActive}>{activeFilterCount}</Text>
          ) : null}
        </TouchableOpacity>
      </View>

      {/* Horizontal status column switcher */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.statusStrip}
        contentContainerStyle={styles.statusStripContent}
      >
        {columns.map((col) => {
          const count = visibleIssues.filter(
            (i) => (i.status || 'New').trim().toLowerCase() === col.name.trim().toLowerCase()
          ).length;
          const active = activeCol?.name === col.name;
          return (
            <TouchableOpacity
              key={col.name}
              style={[styles.statusTab, active && styles.statusTabActive]}
              onPress={() => setSelectedStatus(col.name)}
            >
              <View style={[styles.statusDot, { backgroundColor: col.color }]} />
              <Text style={[styles.statusTabText, active && styles.statusTabTextActive]}>
                {col.name}
              </Text>
              <Text style={[styles.statusCount, active && styles.statusTabTextActive]}>
                {count}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Active column issue cards */}
      <FlatList
        data={colIssues}
        keyExtractor={(item) => String(item.issue_key)}
        contentContainerStyle={styles.listContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor={COLORS.primary}
          />
        }
        ListEmptyComponent={
          <EmptyState
            title={`No issues in ${activeCol?.name || 'this column'}`}
            subtitle="Tap New Issue below or switch status columns to view other items."
            actionLabel={activeCol ? `Add to ${activeCol.name}` : 'Create issue'}
            onAction={() => onCreateIssue(activeCol?.name)}
          />
        }
        renderItem={({ item }) => {
          const tags = parseTags(item.tags).slice(0, 2);
          const assignees = item.assignees || [];
          return (
            <View style={styles.card}>
              <TouchableOpacity activeOpacity={0.7} onPress={() => onSelectIssue(item)}>
                <View style={styles.cardTop}>
                  <View style={styles.keyRow}>
                    <IssueTypeIcon type={item.issue_type} />
                    <Text style={styles.issueKey}>{item.issue_id || `#${item.issue_key}`}</Text>
                  </View>
                  <SeverityText severity={item.severity} />
                </View>

                <Text style={styles.summary} numberOfLines={2}>
                  {item.summary}
                </Text>

                {tags.length > 0 || item.sprint_name ? (
                  <Text style={styles.metaText} numberOfLines={1}>
                    {tags.length > 0 ? tags.join(' · ') : item.sprint_name}
                  </Text>
                ) : null}
              </TouchableOpacity>

              <View style={styles.cardFooter}>
                {assignees.length > 0 ? (
                  <View style={styles.assigneeRow}>
                    <Avatar name={assignees[0].name} email={assignees[0].email_id} size={22} />
                    <Text style={styles.assigneeText} numberOfLines={1}>
                      {formatAssigneeSummary(assignees)}
                    </Text>
                  </View>
                ) : (
                  <Text style={styles.unassigned}>Unassigned</Text>
                )}

                <TouchableOpacity
                  style={styles.moveBtn}
                  onPress={() => setStatusPickerIssue(item)}
                >
                  <Text style={styles.moveBtnText} numberOfLines={1}>
                    {item.status}
                  </Text>
                  <Ionicons name="chevron-down" size={14} color={COLORS.textSecondary} />
                </TouchableOpacity>
              </View>
            </View>
          );
        }}
      />

      {/* Quick status mover modal */}
      <Modal
        visible={Boolean(statusPickerIssue)}
        transparent
        animationType="slide"
        onRequestClose={() => setStatusPickerIssue(null)}
      >
        <TouchableOpacity
          style={styles.sheetBackdrop}
          activeOpacity={1}
          onPress={() => setStatusPickerIssue(null)}
        >
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>
              Move {statusPickerIssue?.issue_id} to status
            </Text>
            {columns.map((col) => {
              const current =
                statusPickerIssue?.status.toLowerCase() === col.name.toLowerCase();
              return (
                <TouchableOpacity
                  key={col.name}
                  style={[styles.sheetOption, current && styles.sheetOptionActive]}
                  onPress={async () => {
                    if (statusPickerIssue && !current) {
                      await updateIssue(statusPickerIssue, { status: col.name });
                    }
                    setStatusPickerIssue(null);
                  }}
                >
                  <View style={styles.sheetOptionLeft}>
                    <View style={[styles.statusDot, { backgroundColor: col.color }]} />
                    <Text style={styles.sheetOptionText}>{col.name}</Text>
                  </View>
                  {current ? <Ionicons name="checkmark" size={18} color={COLORS.primary} /> : null}
                </TouchableOpacity>
              );
            })}
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Filters modal */}
      <Modal
        visible={filtersOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setFiltersOpen(false)}
      >
        <View style={styles.sheetBackdrop}>
          <View style={[styles.sheet, styles.filterSheet]}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>Filter issues</Text>
              <TouchableOpacity onPress={() => setFiltersOpen(false)} hitSlop={8}>
                <Ionicons name="close" size={22} color={COLORS.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.filterBody}>
              <Text style={styles.filterGroupLabel}>Sprint</Text>
              <View style={styles.chipWrap}>
                <TouchableOpacity
                  style={[styles.chip, filters.sprintId === 'all' && styles.chipActive]}
                  onPress={() => patchFilters({ sprintId: 'all' })}
                >
                  <Text style={[styles.chipText, filters.sprintId === 'all' && styles.chipTextActive]}>
                    All sprints
                  </Text>
                </TouchableOpacity>
                {sprints.map((sp) => (
                  <TouchableOpacity
                    key={sp.sprint_id}
                    style={[styles.chip, filters.sprintId === sp.sprint_id && styles.chipActive]}
                    onPress={() => patchFilters({ sprintId: sp.sprint_id })}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        filters.sprintId === sp.sprint_id && styles.chipTextActive,
                      ]}
                    >
                      {sp.sprint_name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.filterGroupLabel}>Severity</Text>
              <View style={styles.chipWrap}>
                <TouchableOpacity
                  style={[styles.chip, filters.severity === 'all' && styles.chipActive]}
                  onPress={() => patchFilters({ severity: 'all' })}
                >
                  <Text style={[styles.chipText, filters.severity === 'all' && styles.chipTextActive]}>
                    All
                  </Text>
                </TouchableOpacity>
                {ISSUE_SEVERITIES.map((sev) => (
                  <TouchableOpacity
                    key={sev}
                    style={[styles.chip, filters.severity === sev && styles.chipActive]}
                    onPress={() => patchFilters({ severity: sev })}
                  >
                    <Text
                      style={[styles.chipText, filters.severity === sev && styles.chipTextActive]}
                    >
                      {formatSeverityLabel(sev)}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.filterGroupLabel}>Issue Type</Text>
              <View style={styles.chipWrap}>
                <TouchableOpacity
                  style={[styles.chip, filters.issueType === 'all' && styles.chipActive]}
                  onPress={() => patchFilters({ issueType: 'all' })}
                >
                  <Text
                    style={[styles.chipText, filters.issueType === 'all' && styles.chipTextActive]}
                  >
                    All
                  </Text>
                </TouchableOpacity>
                {ISSUE_TYPES.map((t) => (
                  <TouchableOpacity
                    key={t}
                    style={[styles.chip, filters.issueType === t && styles.chipActive]}
                    onPress={() => patchFilters({ issueType: t })}
                  >
                    <Text style={[styles.chipText, filters.issueType === t && styles.chipTextActive]}>
                      {formatIssueTypeLabel(t)}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.filterGroupLabel}>Assignee</Text>
              <View style={styles.chipWrap}>
                {(['all', 'me', 'unassigned'] as const).map((preset) => (
                  <TouchableOpacity
                    key={preset}
                    style={[styles.chip, filters.assigneeId === preset && styles.chipActive]}
                    onPress={() => patchFilters({ assigneeId: preset })}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        filters.assigneeId === preset && styles.chipTextActive,
                      ]}
                    >
                      {preset === 'all'
                        ? 'Anyone'
                        : preset === 'me'
                          ? 'Assigned to me'
                          : 'Unassigned'}
                    </Text>
                  </TouchableOpacity>
                ))}
                {members.map((m) => (
                  <TouchableOpacity
                    key={m.user_id}
                    style={[styles.chip, filters.assigneeId === m.user_id && styles.chipActive]}
                    onPress={() => patchFilters({ assigneeId: m.user_id })}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        filters.assigneeId === m.user_id && styles.chipTextActive,
                      ]}
                    >
                      {m.name || m.email_id}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </ScrollView>

            <View style={styles.filterFooter}>
              <TouchableOpacity
                style={styles.clearBtn}
                onPress={() =>
                  setFilters({
                    ...filters,
                    search: '',
                    sprintId: 'all',
                    severity: 'all',
                    issueType: 'all',
                    assigneeId: 'all',
                  })
                }
              >
                <Text style={styles.clearBtnText}>Reset</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.applyBtn}
                onPress={() => setFiltersOpen(false)}
              >
                <Text style={styles.applyBtnText}>Show {visibleIssues.length} issues</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bgSurface,
  },
  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: COLORS.bg,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 40,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.bgSurface,
    paddingHorizontal: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: COLORS.text,
    paddingVertical: 6,
  },
  toolbarBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 40,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.bg,
    paddingHorizontal: 10,
  },
  toolbarBtnActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primarySoft,
  },
  toolbarBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  toolbarBtnTextActive: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.primary,
  },
  statusStrip: {
    flexGrow: 0,
    backgroundColor: COLORS.bgSurface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  statusStripContent: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 8,
  },
  statusTab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 38,
    paddingHorizontal: 12,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.bg,
  },
  statusTabActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primarySoft,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 2,
  },
  statusTabText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  statusTabTextActive: {
    color: COLORS.primary,
  },
  statusCount: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  listContent: {
    padding: 12,
    gap: 10,
    paddingBottom: 28,
  },
  card: {
    backgroundColor: COLORS.bg,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  keyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  issueKey: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  summary: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.text,
    lineHeight: 21,
  },
  metaText: {
    marginTop: 6,
    fontSize: 12,
    color: COLORS.textMuted,
  },
  cardFooter: {
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.bgSubtle,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  assigneeRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  assigneeText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.textSecondary,
  },
  unassigned: {
    fontSize: 12,
    color: COLORS.textSubtle,
  },
  moveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 34,
    paddingHorizontal: 10,
    borderRadius: RADII.sm,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.bgSurface,
    maxWidth: 140,
  },
  moveBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.text,
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: COLORS.overlay,
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: COLORS.bg,
    borderTopLeftRadius: RADII.xl,
    borderTopRightRadius: RADII.xl,
    padding: 20,
    gap: 8,
  },
  filterSheet: {
    maxHeight: '82%',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  sheetTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.text,
    marginBottom: 4,
  },
  sheetOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 46,
    paddingHorizontal: 12,
    borderRadius: RADII.md,
  },
  sheetOptionActive: {
    backgroundColor: COLORS.primarySoft,
  },
  sheetOptionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  sheetOptionText: {
    fontSize: 15,
    fontWeight: '500',
    color: COLORS.text,
  },
  filterBody: {
    gap: 14,
    paddingBottom: 16,
  },
  filterGroupLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    minHeight: 36,
    justifyContent: 'center',
    paddingHorizontal: 12,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.bgSurface,
  },
  chipActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.primarySoft,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '500',
    color: COLORS.textSecondary,
  },
  chipTextActive: {
    color: COLORS.primary,
    fontWeight: '600',
  },
  filterFooter: {
    flexDirection: 'row',
    gap: 10,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
  },
  clearBtn: {
    minHeight: 44,
    paddingHorizontal: 18,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.borderInput,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clearBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  applyBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: RADII.md,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
});
