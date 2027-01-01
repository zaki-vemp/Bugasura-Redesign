import React, { useState } from 'react';
import {
  Image,
  Linking,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { ResizeMode, Video } from 'expo-av';
import { Ionicons } from '@expo/vector-icons';
import type { BugasuraAttachment } from '../types/bugasura';
import { getAttachmentMediaKind, getAttachmentUrl } from '../lib/utils';
import { COLORS, RADII } from '../theme/tokens';

interface AttachmentViewerProps {
  attachments: BugasuraAttachment[];
  onDelete?: (fileName: string) => void;
}

export function AttachmentViewer({ attachments, onDelete }: AttachmentViewerProps) {
  const [lightboxImage, setLightboxImage] = useState<{ url: string; name: string } | null>(null);

  if (attachments.length === 0) return null;

  return (
    <View style={styles.section}>
      <Text style={styles.heading}>Attachments ({attachments.length})</Text>
      <View style={styles.list}>
        {attachments.map((att, idx) => {
          const url = getAttachmentUrl(att);
          const kind = getAttachmentMediaKind(att);
          const key = `${att.attachment_id || att.file_name}-${idx}`;

          if (kind === 'image' && url) {
            return (
              <View key={key} style={styles.mediaCard}>
                <TouchableOpacity
                  activeOpacity={0.85}
                  onPress={() => setLightboxImage({ url, name: att.file_name })}
                >
                  <Image source={{ uri: url }} style={styles.imagePreview} resizeMode="cover" />
                </TouchableOpacity>
                <View style={styles.mediaFooter}>
                  <Text style={styles.fileName} numberOfLines={1}>
                    {att.file_name}
                  </Text>
                  <View style={styles.footerActions}>
                    <TouchableOpacity onPress={() => Linking.openURL(url)} hitSlop={8}>
                      <Ionicons name="open-outline" size={18} color={COLORS.primary} />
                    </TouchableOpacity>
                    {onDelete ? (
                      <TouchableOpacity onPress={() => onDelete(att.file_name)} hitSlop={8}>
                        <Ionicons name="trash-outline" size={18} color={COLORS.dangerText} />
                      </TouchableOpacity>
                    ) : null}
                  </View>
                </View>
              </View>
            );
          }

          if (kind === 'video' && url) {
            return (
              <View key={key} style={styles.mediaCard}>
                <Video
                  source={{ uri: url }}
                  style={styles.videoPlayer}
                  useNativeControls
                  resizeMode={ResizeMode.CONTAIN}
                  shouldPlay={false}
                />
                <View style={styles.mediaFooter}>
                  <View style={styles.videoTitleRow}>
                    <Ionicons name="videocam-outline" size={15} color={COLORS.primary} />
                    <Text style={styles.fileName} numberOfLines={1}>
                      {att.file_name}
                    </Text>
                  </View>
                  <View style={styles.footerActions}>
                    <TouchableOpacity onPress={() => Linking.openURL(url)} hitSlop={8}>
                      <Ionicons name="open-outline" size={18} color={COLORS.primary} />
                    </TouchableOpacity>
                    {onDelete ? (
                      <TouchableOpacity onPress={() => onDelete(att.file_name)} hitSlop={8}>
                        <Ionicons name="trash-outline" size={18} color={COLORS.dangerText} />
                      </TouchableOpacity>
                    ) : null}
                  </View>
                </View>
              </View>
            );
          }

          return (
            <View key={key} style={styles.fileRow}>
              <Ionicons name="document-attach-outline" size={18} color={COLORS.textMuted} />
              <TouchableOpacity
                style={styles.fileLink}
                disabled={!url}
                onPress={() => url && Linking.openURL(url)}
              >
                <Text style={[styles.fileName, url ? styles.linkText : null]} numberOfLines={1}>
                  {att.file_name}
                </Text>
              </TouchableOpacity>
              {onDelete ? (
                <TouchableOpacity onPress={() => onDelete(att.file_name)} hitSlop={8}>
                  <Ionicons name="trash-outline" size={18} color={COLORS.dangerText} />
                </TouchableOpacity>
              ) : null}
            </View>
          );
        })}
      </View>

      <Modal
        visible={Boolean(lightboxImage)}
        transparent
        animationType="fade"
        onRequestClose={() => setLightboxImage(null)}
      >
        <View style={styles.lightboxBackdrop}>
          <View style={styles.lightboxHeader}>
            <Text style={styles.lightboxTitle} numberOfLines={1}>
              {lightboxImage?.name}
            </Text>
            <TouchableOpacity
              style={styles.lightboxClose}
              onPress={() => setLightboxImage(null)}
              accessibilityLabel="Close preview"
            >
              <Ionicons name="close" size={24} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
          {lightboxImage ? (
            <Image
              source={{ uri: lightboxImage.url }}
              style={styles.lightboxImage}
              resizeMode="contain"
            />
          ) : null}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 10,
  },
  heading: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  list: {
    gap: 10,
  },
  mediaCard: {
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.bgSurface,
    overflow: 'hidden',
  },
  imagePreview: {
    width: '100%',
    height: 180,
    backgroundColor: COLORS.bgSubtle,
  },
  videoPlayer: {
    width: '100%',
    height: 210,
    backgroundColor: '#091E42',
  },
  mediaFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 10,
    backgroundColor: COLORS.bg,
  },
  videoTitleRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  footerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  fileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: RADII.md,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.bgSurface,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  fileLink: {
    flex: 1,
  },
  fileName: {
    flex: 1,
    fontSize: 13,
    color: COLORS.text,
    fontWeight: '500',
  },
  linkText: {
    color: COLORS.primary,
  },
  lightboxBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(9, 30, 66, 0.92)',
    justifyContent: 'center',
  },
  lightboxHeader: {
    position: 'absolute',
    top: 48,
    left: 16,
    right: 16,
    zIndex: 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  lightboxTitle: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  lightboxClose: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lightboxImage: {
    width: '100%',
    height: '75%',
  },
});
