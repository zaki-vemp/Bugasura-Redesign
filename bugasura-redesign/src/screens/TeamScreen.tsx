import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useWorkspace } from '../context/WorkspaceContext';
import { getDisplayName } from '../lib/utils';
import { Avatar } from '../components/UiPrimitives';
import { COLORS, RADII } from '../theme/tokens';

export function TeamScreen() {
  const {
    mode,
    currentUser,
    teams,
    activeTeamId,
    selectTeam,
    projects,
    activeProjectId,
    selectProject,
    members,
    issues,
    disconnect,
  } = useWorkspace();

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      {/* Workspace switcher */}
      <View style={styles.section}>
        <Text style={styles.sectionLabel}>Team</Text>
        <View style={styles.optionBox}>
          {teams.map((team) => {
            const active = Number(team.team_id) === Number(activeTeamId);
            return (
              <TouchableOpacity
                key={team.team_id}
                style={[styles.optionRow, active && styles.optionRowActive]}
                onPress={() => selectTeam(team.team_id)}
              >
                <Text style={[styles.optionText, active && styles.optionTextActive]}>
                  {team.team_name}
                </Text>
                {active ? <Ionicons name="checkmark" size={18} color={COLORS.primary} /> : null}
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionLabel}>Project</Text>
        <View style={styles.optionBox}>
          {projects.map((proj) => {
            const active = Number(proj.project_id) === Number(activeProjectId);
            return (
              <TouchableOpacity
                key={proj.project_id}
                style={[styles.optionRow, active && styles.optionRowActive]}
                onPress={() => selectProject(proj.project_id)}
              >
                <Text style={[styles.optionText, active && styles.optionTextActive]}>
                  {proj.project_name} {proj.issue_prefix ? `(${proj.issue_prefix})` : ''}
                </Text>
                {active ? <Ionicons name="checkmark" size={18} color={COLORS.primary} /> : null}
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Members */}
      <View style={styles.section}>
        <Text style={styles.sectionLabel}>Team Members ({members.length})</Text>
        <View style={styles.optionBox}>
          {members.map((member) => {
            const assignedCount = issues.filter((issue) =>
              (issue.assignees || []).some((a) => Number(a.user_id) === Number(member.user_id))
            ).length;
            const role =
              member.is_owner === 1
                ? 'Owner'
                : member.is_admin === 1 || member.is_team_admin === 1
                  ? 'Admin'
                  : 'Member';
            return (
              <View key={member.user_id} style={styles.memberRow}>
                <Avatar name={member.name} email={member.email_id} size={34} />
                <View style={styles.memberInfo}>
                  <Text style={styles.memberName} numberOfLines={1}>
                    {getDisplayName(member)}
                  </Text>
                  <Text style={styles.memberSub} numberOfLines={1}>
                    {member.email_id} · {role}
                  </Text>
                </View>
                <View style={styles.workload}>
                  <Text style={styles.workloadNum}>{assignedCount}</Text>
                  <Text style={styles.workloadSub}>assigned</Text>
                </View>
              </View>
            );
          })}
        </View>
      </View>

      {/* Signed-in Account & Sign Out */}
      <View style={styles.accountCard}>
        <View style={styles.accountTop}>
          <Avatar name={getDisplayName(currentUser)} email={currentUser?.email_id} size={36} />
          <View style={styles.memberInfo}>
            <Text style={styles.memberName}>{getDisplayName(currentUser)}</Text>
            <Text style={styles.memberSub}>
              {mode === 'sample' ? 'Sample preview mode' : currentUser?.email_id}
            </Text>
          </View>
        </View>
        <TouchableOpacity style={styles.signOutBtn} onPress={disconnect}>
          <Ionicons name="log-out-outline" size={18} color={COLORS.dangerText} />
          <Text style={styles.signOutText}>
            {mode === 'sample' ? 'Connect live Bugasura account' : 'Disconnect workspace'}
          </Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bgSurface },
  content: { padding: 14, gap: 18, paddingBottom: 36 },
  section: { gap: 8 },
  sectionLabel: { fontSize: 12, fontWeight: '700', color: COLORS.textSecondary },
  optionBox: {
    backgroundColor: COLORS.bg,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 46,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  optionRowActive: { backgroundColor: COLORS.primarySoft },
  optionText: { fontSize: 14, fontWeight: '500', color: COLORS.text },
  optionTextActive: { color: COLORS.primary, fontWeight: '600' },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  memberInfo: { flex: 1 },
  memberName: { fontSize: 14, fontWeight: '600', color: COLORS.text },
  memberSub: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  workload: { alignItems: 'flex-end' },
  workloadNum: { fontSize: 15, fontWeight: '700', color: COLORS.text },
  workloadSub: { fontSize: 11, color: COLORS.textMuted },
  accountCard: {
    backgroundColor: COLORS.bg,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 14,
    gap: 14,
  },
  accountTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  signOutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 44,
    borderRadius: RADII.md,
    backgroundColor: COLORS.dangerSoft,
  },
  signOutText: { fontSize: 14, fontWeight: '600', color: COLORS.dangerText },
});
