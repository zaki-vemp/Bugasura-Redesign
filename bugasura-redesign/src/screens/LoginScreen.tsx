import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Linking,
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
import type { AuthScheme } from '../types/bugasura';
import { useWorkspace } from '../context/WorkspaceContext';
import { ErrorBanner } from '../components/UiPrimitives';
import { COLORS, RADII } from '../theme/tokens';

export function LoginScreen() {
  const { connectLive, startSample, connecting, authError, clearAuthError } = useWorkspace();
  const [scheme, setScheme] = useState<AuthScheme>('Basic');
  const [token, setToken] = useState('');
  const [showToken, setShowToken] = useState(false);

  const handleSubmit = async () => {
    if (!token.trim() || connecting) return;
    await connectLive(scheme, token.trim());
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {/* Brand Header */}
          <View style={styles.brandRow}>
            <View style={styles.brandIcon}>
              <Ionicons name="albums" size={20} color="#FFFFFF" />
            </View>
            <View>
              <Text style={styles.brandTitle}>Bugasura Redesign</Text>
              <Text style={styles.brandSub}>Mobile Workspace</Text>
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.title}>Sign in to your workspace</Text>
            <Text style={styles.subtitle}>
              Connect with your personal Bugasura API key or access token. Stored encrypted on this
              device.
            </Text>

            {authError ? (
              <View style={styles.errorWrap}>
                <ErrorBanner message={authError} onDismiss={clearAuthError} />
              </View>
            ) : null}

            {/* Auth scheme segmented switch */}
            <View style={styles.segment}>
              {(['Basic', 'Bearer'] as AuthScheme[]).map((item) => {
                const active = scheme === item;
                return (
                  <TouchableOpacity
                    key={item}
                    style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                    onPress={() => {
                      setScheme(item);
                      clearAuthError();
                    }}
                  >
                    <Text style={[styles.segmentLabel, active && styles.segmentLabelActive]}>
                      {item === 'Basic' ? 'API Key (Basic)' : 'Access Token (Bearer)'}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.fieldLabel}>
              {scheme === 'Basic' ? 'Bugasura API Key' : 'OAuth Access Token'}
            </Text>
            <View style={styles.inputRow}>
              <Ionicons name="key-outline" size={18} color={COLORS.textMuted} />
              <TextInput
                value={token}
                onChangeText={setToken}
                placeholder={
                  scheme === 'Basic'
                    ? 'Paste your API key from Bugasura'
                    : 'Paste your Bearer access token'
                }
                placeholderTextColor={COLORS.textSubtle}
                secureTextEntry={!showToken}
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.input}
                returnKeyType="go"
                onSubmitEditing={handleSubmit}
              />
              <TouchableOpacity
                onPress={() => setShowToken((v) => !v)}
                hitSlop={10}
                accessibilityLabel={showToken ? 'Hide token' : 'Show token'}
              >
                <Ionicons
                  name={showToken ? 'eye-off-outline' : 'eye-outline'}
                  size={20}
                  color={COLORS.textMuted}
                />
              </TouchableOpacity>
            </View>

            {scheme === 'Basic' ? (
              <View style={styles.guideBox}>
                <View style={styles.guideHeader}>
                  <Text style={styles.guideTitle}>How to find your API key</Text>
                  <TouchableOpacity
                    style={styles.guideLinkBtn}
                    onPress={() => Linking.openURL('https://my.bugasura.io/account/userprofile')}
                  >
                    <Text style={styles.guideLink}>Open Bugasura</Text>
                    <Ionicons name="open-outline" size={13} color={COLORS.primary} />
                  </TouchableOpacity>
                </View>
                <Text style={styles.guideStep}>
                  1. Sign in at my.bugasura.io/account/userprofile
                </Text>
                <Text style={styles.guideStep}>
                  2. Open the API Key section and copy your personal key (or generate a new one).
                </Text>
                <Text style={styles.guideStep}>
                  3. Paste it above and tap Connect workspace.
                </Text>
              </View>
            ) : (
              <Text style={styles.bearerHint}>
                Use Bearer if you already have an OAuth access token issued by Bugasura.
              </Text>
            )}

            <TouchableOpacity
              style={[styles.primaryBtn, (!token.trim() || connecting) && styles.btnDisabled]}
              disabled={!token.trim() || connecting}
              onPress={handleSubmit}
            >
              <Text style={styles.primaryBtnText}>
                {connecting ? 'Verifying with Bugasura...' : 'Connect workspace'}
              </Text>
              {!connecting ? <Ionicons name="arrow-forward" size={18} color="#FFFFFF" /> : null}
            </TouchableOpacity>

            <TouchableOpacity style={styles.secondaryBtn} onPress={startSample}>
              <Text style={styles.secondaryBtnText}>Preview with sample data</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.securityNote}>
            <Ionicons name="lock-closed-outline" size={14} color={COLORS.textMuted} />
            <Text style={styles.securityText}>
              Credentials are stored securely via iOS Keychain / Android Keystore.
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: COLORS.bgSurface,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    padding: 20,
    gap: 18,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 8,
  },
  brandIcon: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: COLORS.text,
  },
  brandSub: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
  card: {
    backgroundColor: COLORS.bg,
    borderRadius: RADII.lg,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 20,
  },
  title: {
    fontSize: 20,
    fontWeight: '700',
    color: COLORS.text,
  },
  subtitle: {
    marginTop: 6,
    fontSize: 14,
    lineHeight: 20,
    color: COLORS.textMuted,
  },
  errorWrap: {
    marginTop: 14,
  },
  segment: {
    marginTop: 18,
    flexDirection: 'row',
    backgroundColor: COLORS.bgSubtle,
    borderRadius: RADII.md,
    padding: 4,
    gap: 4,
  },
  segmentBtn: {
    flex: 1,
    minHeight: 38,
    borderRadius: RADII.sm,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  segmentBtnActive: {
    backgroundColor: COLORS.bg,
  },
  segmentLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textMuted,
  },
  segmentLabelActive: {
    color: COLORS.text,
  },
  fieldLabel: {
    marginTop: 16,
    marginBottom: 6,
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 46,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.borderInput,
    backgroundColor: COLORS.bg,
    paddingHorizontal: 12,
  },
  input: {
    flex: 1,
    fontSize: 14,
    color: COLORS.text,
    paddingVertical: 10,
  },
  guideBox: {
    marginTop: 14,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.bgSurface,
    padding: 14,
    gap: 6,
  },
  guideHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  guideTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.text,
  },
  guideLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  guideLink: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.primary,
  },
  guideStep: {
    fontSize: 12,
    lineHeight: 18,
    color: COLORS.textSecondary,
  },
  bearerHint: {
    marginTop: 10,
    fontSize: 12,
    color: COLORS.textMuted,
  },
  primaryBtn: {
    marginTop: 18,
    minHeight: 48,
    borderRadius: RADII.md,
    backgroundColor: COLORS.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  btnDisabled: {
    opacity: 0.5,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
  secondaryBtn: {
    marginTop: 10,
    minHeight: 48,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.borderInput,
    backgroundColor: COLORS.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    color: COLORS.text,
    fontSize: 14,
    fontWeight: '600',
  },
  securityNote: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  securityText: {
    fontSize: 12,
    color: COLORS.textMuted,
  },
});
