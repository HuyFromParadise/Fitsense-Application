import { useNavigation } from '@react-navigation/native';
import { useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  HelpCircle,
  Moon,
  RefreshCw,
  Ruler,
  Server,
  Shield,
  SlidersHorizontal,
  Smartphone,
  Sun,
  Trash2,
} from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Linking,
  PermissionsAndroid,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTheme } from '../../../app/providers/ThemeProvider';
import { Button, Card } from '../../../components/common';
import { fetchHealth } from '../../../services/api/health';
import { Notification, StepCounter } from '../../../services/native';
import {
  SERVER_URLS,
  useSettingsStore,
  type DistanceUnit,
  type ServerEnvironment,
} from '../../../stores/useSettingsStore';
import { useThemeStore, type ThemeMode } from '../../../stores/useThemeStore';

interface PermissionSummary {
  stepStatus: string;
  notificationStatus: string;
  locationGranted: string;
}

const THEME_OPTIONS: Array<{ key: ThemeMode; label: string; icon: 'dark' | 'light' | 'system' }> = [
  { key: 'dark', label: 'Tối (Cam)', icon: 'dark' },
  { key: 'light', label: 'Sáng', icon: 'light' },
  { key: 'system', label: 'Hệ thống', icon: 'system' },
];

const UNIT_OPTIONS: Array<{ key: DistanceUnit; label: string }> = [
  { key: 'km', label: 'Kilomét (km)' },
  { key: 'mi', label: 'Dặm (mi)' },
];

const ENV_OPTIONS: Array<{ key: ServerEnvironment; label: string; hint: string }> = [
  { key: 'render', label: 'Cloud (Render)', hint: SERVER_URLS.render },
  { key: 'emulator', label: 'Android Emulator', hint: SERVER_URLS.emulator },
  { key: 'localhost', label: 'Localhost', hint: SERVER_URLS.localhost },
];

export function SettingsScreen() {
  const { colors, radius, spacing, typography } = useTheme();
  const navigation = useNavigation<any>();
  const queryClient = useQueryClient();

  const themeMode = useThemeStore(s => s.mode);
  const setThemeMode = useThemeStore(s => s.setMode);

  const distanceUnit = useSettingsStore(s => s.distanceUnit);
  const setDistanceUnit = useSettingsStore(s => s.setDistanceUnit);
  const serverEnv = useSettingsStore(s => s.serverEnv);
  const setServerEnv = useSettingsStore(s => s.setServerEnv);

  const [permissions, setPermissions] = useState<PermissionSummary>({
    stepStatus: 'Đang kiểm tra...',
    notificationStatus: 'Đang kiểm tra...',
    locationGranted: 'Đang kiểm tra...',
  });
  const [healthText, setHealthText] = useState<string | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);

  const refreshPermissions = useCallback(async () => {
    const [stepStatus, notificationStatus] = await Promise.all([
      StepCounter.getStatus().catch(() => 'UNAVAILABLE'),
      Notification.ensureReady().catch(() => 'DENIED'),
    ]);

    let locationGranted = 'GRANTED';
    if (Platform.OS === 'android' && PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION) {
      const hasLocation = await PermissionsAndroid.check(
        PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION,
      ).catch(() => false);
      locationGranted = hasLocation ? 'GRANTED' : 'DENIED';
    }

    setPermissions({ stepStatus, notificationStatus, locationGranted });
  }, []);

  useEffect(() => {
    refreshPermissions();
  }, [refreshPermissions]);

  const handleRequestActivityPermission = async () => {
    const result = await StepCounter.requestPermission().catch(() => 'DENIED');
    await refreshPermissions();
    if (result === 'PERMANENTLY_DENIED') {
      Alert.alert(
        'Cần cấp quyền trong Cài đặt',
        'Quyền theo dõi bước chân đã bị từ chối vĩnh viễn. Vui lòng bật lại trong Cài đặt Android.',
        [
          { text: 'Để sau', style: 'cancel' },
          { text: 'Mở Cài đặt', onPress: () => Linking.openSettings() },
        ],
      );
    }
  };

  const handleCheckHealth = async () => {
    setCheckingHealth(true);
    const start = Date.now();
    try {
      const res = await fetchHealth();
      const ms = Date.now() - start;
      setHealthText(`Kết nối OK (${res.status} · ${res.authMode} · ${ms}ms)`);
    } catch (err: any) {
      setHealthText(`Lỗi kết nối: ${err?.message ?? 'Không thể liên hệ server'}`);
    } finally {
      setCheckingHealth(false);
    }
  };

  const handleClearCache = () => {
    queryClient.clear();
    Alert.alert('Đã dọn bộ nhớ đệm', 'Dữ liệu cache React Query đã được làm mới.');
  };

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]} edges={['bottom']}>
      <ScrollView
        contentContainerStyle={{ padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl }}>
        {/* Theme Selection */}
        <Card>
          <View style={[styles.sectionHeader, { gap: spacing.xs, marginBottom: spacing.sm }]}>
            <SlidersHorizontal size={18} color={colors.primary} strokeWidth={2.2} />
            <Text style={[typography.heading, { color: colors.text }]}>Giao diện ứng dụng</Text>
          </View>
          <View style={[styles.pillRow, { gap: spacing.xs }]}>
            {THEME_OPTIONS.map(opt => {
              const active = themeMode === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  accessibilityRole="button"
                  accessibilityLabel={`Giao diện ${opt.label}`}
                  accessibilityState={{ selected: active }}
                  onPress={() => setThemeMode(opt.key)}
                  style={[
                    styles.choicePill,
                    {
                      backgroundColor: active ? colors.primary : colors.surfaceAlt,
                      borderColor: active ? colors.primary : colors.border,
                      borderRadius: radius.md,
                    },
                  ]}>
                  {opt.icon === 'dark' ? (
                    <Moon size={14} color={active ? colors.onPrimary : colors.textMuted} />
                  ) : opt.icon === 'light' ? (
                    <Sun size={14} color={active ? colors.onPrimary : colors.textMuted} />
                  ) : (
                    <Smartphone size={14} color={active ? colors.onPrimary : colors.textMuted} />
                  )}
                  <Text
                    style={[
                      typography.label,
                      { color: active ? colors.onPrimary : colors.text },
                    ]}>
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Card>

        {/* Units */}
        <Card>
          <View style={[styles.sectionHeader, { gap: spacing.xs, marginBottom: spacing.sm }]}>
            <Ruler size={18} color={colors.primary} strokeWidth={2.2} />
            <Text style={[typography.heading, { color: colors.text }]}>Đơn vị quãng đường</Text>
          </View>
          <View style={[styles.pillRow, { gap: spacing.xs }]}>
            {UNIT_OPTIONS.map(opt => {
              const active = distanceUnit === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  accessibilityRole="button"
                  accessibilityLabel={`Đơn vị ${opt.label}`}
                  accessibilityState={{ selected: active }}
                  onPress={() => setDistanceUnit(opt.key)}
                  style={[
                    styles.choicePill,
                    {
                      backgroundColor: active ? colors.primary : colors.surfaceAlt,
                      borderColor: active ? colors.primary : colors.border,
                      borderRadius: radius.md,
                    },
                  ]}>
                  <Text
                    style={[
                      typography.label,
                      { color: active ? colors.onPrimary : colors.text },
                    ]}>
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </Card>

        {/* Permissions */}
        <Card>
          <View style={[styles.sectionHeader, { gap: spacing.xs, marginBottom: spacing.sm }]}>
            <Shield size={18} color={colors.primary} strokeWidth={2.2} />
            <Text style={[typography.heading, { color: colors.text }]}>Quyền hệ thống</Text>
          </View>
          <View style={{ gap: spacing.xs, marginBottom: spacing.md }}>
            <View style={styles.kvRow}>
              <Text style={[typography.body, { color: colors.textMuted }]}>Cảm biến bước chân</Text>
              <Text style={[typography.label, { color: colors.text }]}>{permissions.stepStatus}</Text>
            </View>
            <View style={styles.kvRow}>
              <Text style={[typography.body, { color: colors.textMuted }]}>Vị trí GPS</Text>
              <Text style={[typography.label, { color: colors.text }]}>
                {permissions.locationGranted}
              </Text>
            </View>
            <View style={styles.kvRow}>
              <Text style={[typography.body, { color: colors.textMuted }]}>Thông báo đẩy</Text>
              <Text style={[typography.label, { color: colors.text }]}>
                {permissions.notificationStatus}
              </Text>
            </View>
          </View>
          <View style={[styles.pillRow, { gap: spacing.sm }]}>
            <Button
              title="Cấp quyền đếm bước"
              variant="secondary"
              onPress={handleRequestActivityPermission}
              style={{ flex: 1 }}
            />
            <Button
              title="Mở cài đặt Android"
              variant="ghost"
              onPress={() => Linking.openSettings()}
              style={{ flex: 1 }}
            />
          </View>
        </Card>

        {/* Server Environment */}
        <Card>
          <View style={[styles.sectionHeader, { gap: spacing.xs, marginBottom: spacing.sm }]}>
            <Server size={18} color={colors.primary} strokeWidth={2.2} />
            <Text style={[typography.heading, { color: colors.text }]}>Máy chủ API & Cache</Text>
          </View>
          <View style={{ gap: spacing.xs, marginBottom: spacing.sm }}>
            {ENV_OPTIONS.map(opt => {
              const active = serverEnv === opt.key;
              return (
                <Pressable
                  key={opt.key}
                  accessibilityRole="button"
                  accessibilityLabel={`Máy chủ ${opt.label}`}
                  accessibilityState={{ selected: active }}
                  onPress={() => {
                    setServerEnv(opt.key);
                    setHealthText(null);
                  }}
                  style={[
                    styles.envCard,
                    {
                      backgroundColor: active ? colors.primaryMuted : colors.surfaceAlt,
                      borderColor: active ? colors.primary : colors.border,
                      borderRadius: radius.md,
                    },
                  ]}>
                  <Text style={[typography.label, { color: colors.text }]}>{opt.label}</Text>
                  <Text style={[typography.caption, { color: colors.textMuted }]}>{opt.hint}</Text>
                </Pressable>
              );
            })}
          </View>

          {healthText ? (
            <Text
              style={[
                typography.caption,
                { color: colors.text, marginBottom: spacing.sm },
              ]}>
              {healthText}
            </Text>
          ) : null}

          <View style={[styles.pillRow, { gap: spacing.sm }]}>
            <Button
              title="Kiểm tra máy chủ"
              variant="secondary"
              loading={checkingHealth}
              onPress={handleCheckHealth}
              style={{ flex: 1 }}
            />
            <Button
              title="Xóa Cache"
              variant="ghost"
              onPress={handleClearCache}
            />
          </View>
        </Card>

        {/* Quick Navigation Links */}
        <Card style={{ gap: spacing.sm }}>
          <Button
            title="Cài đặt thông báo & Nhắc nhở"
            variant="secondary"
            onPress={() => navigation.navigate('NotificationSettings')}
          />
          <Button
            title="Hộp thư thông báo"
            variant="secondary"
            onPress={() => navigation.navigate('NotificationsInbox')}
          />
          <Button
            title="Bảng điều khiển Quản trị (Admin)"
            variant="ghost"
            onPress={() => navigation.navigate('AdminPanel')}
          />
          <Button
            title="Hướng dẫn & Giới thiệu FitSense"
            variant="ghost"
            onPress={() => navigation.navigate('HelpAbout')}
          />
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

export const settingsScreenIcons = { Bell, HelpCircle, RefreshCw, Trash2 };

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  pillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  choicePill: {
    flex: 1,
    minWidth: 96,
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderWidth: 1,
  },
  kvRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  envCard: {
    minHeight: 48,
    justifyContent: 'center',
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
});
