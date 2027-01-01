import React from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, RADII, SEVERITY_COLORS } from '../theme/tokens';
import { formatSeverityLabel, getAvatarColor, getInitials } from '../lib/utils';

export function Avatar({
  name,
  email,
  size = 28,
}: {
  name?: string;
  email?: string;
  size?: number;
}) {
  const initials = getInitials(name, email);
  const bg = getAvatarColor(name || email || 'U');
  return (
    <View
      style={[
        styles.avatar,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: bg },
      ]}
    >
      <Text style={[styles.avatarText, { fontSize: Math.max(10, Math.round(size * 0.4)) }]}>
        {initials}
      </Text>
    </View>
  );
}

export function IssueTypeIcon({ type }: { type?: string }) {
  const normalized = (type || 'BUG').toUpperCase();
  if (normalized === 'BUG') {
    return <Ionicons name="bug" size={14} color="#DE350B" />;
  }
  if (normalized === 'ENHANCEMENT') {
    return <Ionicons name="sparkles" size={14} color="#6E5DC6" />;
  }
  if (normalized === 'STORY') {
    return <Ionicons name="bookmark" size={14} color="#1F845A" />;
  }
  return <Ionicons name="checkbox" size={14} color={COLORS.primary} />;
}

export function SeverityText({ severity }: { severity?: string }) {
  const key = (severity || 'MEDIUM').toUpperCase();
  const palette = SEVERITY_COLORS[key] || SEVERITY_COLORS.MEDIUM;
  return (
    <Text style={[styles.severityText, { color: palette.text }]}>
      {formatSeverityLabel(severity)}
    </Text>
  );
}

export function ErrorBanner({
  message,
  onDismiss,
}: {
  message: string;
  onDismiss?: () => void;
}) {
  return (
    <View style={styles.errorBanner}>
      <Ionicons name="alert-circle" size={16} color={COLORS.dangerText} />
      <Text style={styles.errorText}>{message}</Text>
      {onDismiss ? (
        <TouchableOpacity onPress={onDismiss} hitSlop={8}>
          <Ionicons name="close" size={16} color={COLORS.dangerText} />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

export function EmptyState({
  title,
  subtitle,
  actionLabel,
  onAction,
}: {
  title: string;
  subtitle: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.emptyBox}>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptySub}>{subtitle}</Text>
      {actionLabel && onAction ? (
        <TouchableOpacity style={styles.emptyBtn} onPress={onAction}>
          <Text style={styles.emptyBtnText}>{actionLabel}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

export function LoadingCenter({ label = 'Loading...' }: { label?: string }) {
  return (
    <View style={styles.loadingWrap}>
      <ActivityIndicator size="small" color={COLORS.primary} />
      <Text style={styles.loadingText}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  avatar: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  severityText: {
    fontSize: 12,
    fontWeight: '600',
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: COLORS.dangerSoft,
    borderColor: '#FFD5D2',
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  errorText: {
    flex: 1,
    fontSize: 13,
    color: COLORS.dangerText,
    lineHeight: 18,
  },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: COLORS.borderInput,
    backgroundColor: COLORS.bg,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: COLORS.text,
  },
  emptySub: {
    marginTop: 6,
    fontSize: 13,
    color: COLORS.textMuted,
    textAlign: 'center',
    lineHeight: 19,
  },
  emptyBtn: {
    marginTop: 14,
    backgroundColor: COLORS.primary,
    borderRadius: RADII.md,
    paddingHorizontal: 16,
    paddingVertical: 10,
    minHeight: 44,
    justifyContent: 'center',
  },
  emptyBtnText: {
    color: '#FFFFFF',
    fontWeight: '600',
    fontSize: 14,
  },
  loadingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    padding: 24,
  },
  loadingText: {
    fontSize: 13,
    color: COLORS.textMuted,
  },
});
