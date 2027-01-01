import React, { useState } from 'react';
import {
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import type { BugasuraIssue, IssueFilters } from '../types/bugasura';
import { useWorkspace } from '../context/WorkspaceContext';
import { formatAssigneeSummary, formatShortDate } from '../lib/utils';
import {
  Avatar,
  EmptyState,
  IssueTypeIcon,
  SeverityText,
} from '../components/UiPrimitives';
import { COLORS, RADII } from '../theme/tokens';

const SORT_OPTIONS: Array<{ id: IssueFilters['sortBy']; label: string }> = [
  { id: 'issue_id', label: 'Key' },
  { id: 'severity', label: 'Severity' },
  { id: 'status', label: 'Status' },
  { id: 'created_date', label: 'Newest' },
];

export function ListScreen({
  onSelectIssue,
  onCreateIssue,
}: {
  onSelectIssue: (issue: BugasuraIssue) => void;
  onCreateIssue: () => void;
}) {
  const { visibleIssues, filters, patchFilters, refreshProject } = useWorkspace();
  const [refreshing, setRefreshing] = useState(false);

  const handleRefresh = async () => {
    setRefreshing(true);
    await refreshProject();
    setRefreshing(false);
  };

  return (
    <View style={styles.root}>
      <View style={styles.sortBar}>
        <Text style={styles.countText}>{visibleIssues.length} issues</Text>
        <View style={styles.sortTabs}>
          {SORT_OPTIONS.map((opt) => {
            const active = filters.sortBy === opt.id;
            return (
              <TouchableOpacity
                key={opt.id}
                style={[styles.sortBtn, active && styles.sortBtnActive]}
                onPress={() => patchFilters({ sortBy: opt.id })}
              >
                <Text style={[styles.sortText, active && styles.sortTextActive]}>
                  {opt.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <FlatList
        data={visibleIssues}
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
            title="No matching issues"
            subtitle="Adjust your search or filters, or create a new issue."
            actionLabel="Create issue"
            onAction={onCreateIssue}
          />
        }
        renderItem={({ item }) => {
          const assignees = item.assignees || [];
          return (
            <TouchableOpacity
              style={styles.card}
              activeOpacity={0.75}
              onPress={() => onSelectIssue(item)}
            >
              <View style={styles.rowTop}>
                <View style={styles.keyWrap}>
                  <IssueTypeIcon type={item.issue_type} />
                  <Text style={styles.keyText}>{item.issue_id || `#${item.issue_key}`}</Text>
                  <Text style={styles.dot}>·</Text>
                  <Text style={styles.statusText}>{item.status}</Text>
                </View>
                <SeverityText severity={item.severity} />
              </View>

              <Text style={styles.summary} numberOfLines={2}>
                {item.summary}
              </Text>

              <View style={styles.rowBottom}>
                {assignees.length > 0 ? (
                  <View style={styles.assigneeRow}>
                    <Avatar name={assignees[0].name} email={assignees[0].email_id} size={20} />
                    <Text style={styles.assigneeName} numberOfLines={1}>
                      {formatAssigneeSummary(assignees)}
                    </Text>
                  </View>
                ) : (
                  <Text style={styles.muted}>Unassigned</Text>
                )}
                <Text style={styles.muted}>{formatShortDate(item.created_date)}</Text>
              </View>
            </TouchableOpacity>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.bgSurface,
  },
  sortBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: COLORS.bg,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
    gap: 8,
  },
  countText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  sortTabs: {
    flexDirection: 'row',
    gap: 6,
  },
  sortBtn: {
    minHeight: 34,
    paddingHorizontal: 10,
    borderRadius: RADII.sm,
    justifyContent: 'center',
    backgroundColor: COLORS.bgSurface,
  },
  sortBtnActive: {
    backgroundColor: COLORS.primarySoft,
  },
  sortText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  sortTextActive: {
    color: COLORS.primary,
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
    gap: 8,
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  keyWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  keyText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  dot: {
    color: COLORS.textSubtle,
  },
  statusText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.primary,
  },
  summary: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.text,
    lineHeight: 20,
  },
  rowBottom: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 2,
  },
  assigneeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  assigneeName: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.textSecondary,
  },
  muted: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
});
