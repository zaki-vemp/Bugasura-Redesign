import React, { useState } from 'react';
import { Modal, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import type { ActiveTab, BugasuraIssue } from './src/types/bugasura';
import { useWorkspace, WorkspaceProvider } from './src/context/WorkspaceContext';
import { LoadingCenter } from './src/components/UiPrimitives';
import { LoginScreen } from './src/screens/LoginScreen';
import { BoardScreen } from './src/screens/BoardScreen';
import { ListScreen } from './src/screens/ListScreen';
import { SprintsScreen } from './src/screens/SprintsScreen';
import { RequirementsScreen } from './src/screens/RequirementsScreen';
import { TeamScreen } from './src/screens/TeamScreen';
import { IssueDetailScreen } from './src/screens/IssueDetailScreen';
import { CreateIssueScreen } from './src/screens/CreateIssueScreen';
import { COLORS, RADII } from './src/theme/tokens';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnReconnect: true,
    },
  },
});

const TABS: Array<{ id: ActiveTab; label: string; icon: keyof typeof Ionicons.glyphMap }> = [
  { id: 'board', label: 'Board', icon: 'albums-outline' },
  { id: 'list', label: 'List', icon: 'list-outline' },
  { id: 'sprints', label: 'Sprints', icon: 'repeat-outline' },
  { id: 'requirements', label: 'Specs', icon: 'document-text-outline' },
  { id: 'team', label: 'Team', icon: 'people-outline' },
];

function MainShell() {
  const {
    booting,
    mode,
    projects,
    activeProjectId,
    issues,
    patchFilters,
  } = useWorkspace();

  const [activeTab, setActiveTab] = useState<ActiveTab>('board');
  const [selectedIssueKey, setSelectedIssueKey] = useState<number | null>(null);
  const [createModal, setCreateModal] = useState<{ open: boolean; status?: string }>({
    open: false,
  });

  if (booting) {
    return (
      <SafeAreaView style={styles.safe}>
        <LoadingCenter label="Starting Bugasura Redesign..." />
      </SafeAreaView>
    );
  }

  if (!mode) {
    return <LoginScreen />;
  }

  const activeProject = projects.find((p) => Number(p.project_id) === Number(activeProjectId));
  const selectedIssue: BugasuraIssue | null =
    selectedIssueKey !== null
      ? issues.find((i) => Number(i.issue_key) === Number(selectedIssueKey)) || null
      : null;

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      {/* Compact top app bar */}
      <View style={styles.topBar}>
        <View style={styles.topLeft}>
          <View style={styles.logoDot}>
            <Ionicons name="albums" size={14} color="#FFFFFF" />
          </View>
          <View style={styles.titleBlock}>
            <Text style={styles.projectTitle} numberOfLines={1}>
              {activeProject?.project_name || 'Bugasura Redesign'}
            </Text>
            {mode === 'sample' ? (
              <Text style={styles.sampleHint}>Sample workspace</Text>
            ) : null}
          </View>
        </View>

        <TouchableOpacity
          style={styles.createBtn}
          onPress={() => setCreateModal({ open: true })}
        >
          <Ionicons name="add" size={18} color="#FFFFFF" />
          <Text style={styles.createBtnText}>New</Text>
        </TouchableOpacity>
      </View>

      {/* Active view */}
      <View style={styles.content}>
        {activeTab === 'board' ? (
          <BoardScreen
            onSelectIssue={(issue) => setSelectedIssueKey(issue.issue_key)}
            onCreateIssue={(status) => setCreateModal({ open: true, status })}
          />
        ) : null}
        {activeTab === 'list' ? (
          <ListScreen
            onSelectIssue={(issue) => setSelectedIssueKey(issue.issue_key)}
            onCreateIssue={() => setCreateModal({ open: true })}
          />
        ) : null}
        {activeTab === 'sprints' ? (
          <SprintsScreen
            onOpenSprintOnBoard={(sprintId) => {
              patchFilters({ sprintId });
              setActiveTab('board');
            }}
          />
        ) : null}
        {activeTab === 'requirements' ? <RequirementsScreen /> : null}
        {activeTab === 'team' ? <TeamScreen /> : null}
      </View>

      {/* Native bottom tab bar */}
      <View style={styles.tabBar}>
        {TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <TouchableOpacity
              key={tab.id}
              style={styles.tabItem}
              onPress={() => setActiveTab(tab.id)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
            >
              {active ? <View style={styles.tabIndicator} /> : null}
              <Ionicons
                name={tab.icon}
                size={20}
                color={active ? COLORS.primary : COLORS.textMuted}
              />
              <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{tab.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Issue detail modal */}
      <Modal
        visible={Boolean(selectedIssue)}
        animationType="slide"
        onRequestClose={() => setSelectedIssueKey(null)}
      >
        {selectedIssue ? (
          <IssueDetailScreen
            issue={selectedIssue}
            onClose={() => setSelectedIssueKey(null)}
          />
        ) : null}
      </Modal>

      {/* Create issue modal */}
      <Modal
        visible={createModal.open}
        animationType="slide"
        onRequestClose={() => setCreateModal({ open: false })}
      >
        <CreateIssueScreen
          defaultStatus={createModal.status}
          onClose={() => setCreateModal({ open: false })}
        />
      </Modal>
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <WorkspaceProvider>
          <StatusBar style="dark" />
          <MainShell />
        </WorkspaceProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: COLORS.bg,
  },
  topBar: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    backgroundColor: COLORS.bg,
    gap: 10,
  },
  topLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  logoDot: {
    width: 28,
    height: 28,
    borderRadius: 6,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleBlock: {
    flex: 1,
  },
  projectTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.text,
  },
  sampleHint: {
    fontSize: 11,
    color: COLORS.primary,
    fontWeight: '500',
  },
  createBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 38,
    paddingHorizontal: 12,
    borderRadius: RADII.md,
    backgroundColor: COLORS.primary,
  },
  createBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  content: {
    flex: 1,
  },
  tabBar: {
    height: 58,
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    backgroundColor: COLORS.bg,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    position: 'relative',
  },
  tabIndicator: {
    position: 'absolute',
    top: 0,
    left: 14,
    right: 14,
    height: 2,
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
    backgroundColor: COLORS.primary,
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: '500',
    color: COLORS.textMuted,
  },
  tabLabelActive: {
    color: COLORS.primary,
    fontWeight: '600',
  },
});
