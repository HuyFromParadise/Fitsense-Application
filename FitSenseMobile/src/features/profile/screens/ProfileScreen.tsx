import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { Activity, Flame, Footprints, Moon, Smartphone, Sun } from 'lucide-react-native';
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  Image,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import type { RootStackParamList } from '../../../app/navigation/types';
import { useTheme } from '../../../app/providers/ThemeProvider';
import { Button, Input, Card, Loading } from '../../../components/common';
import { Notification } from '../../../services/native';
import { syncManager } from '../../../services/sync';
import { useAuthStore } from '../../../stores/useAuthStore';
import { useSettingsStore } from '../../../stores/useSettingsStore';
import { useTodayActivity } from '../../../stores/useTodayActivity';
import { tabularNums } from '../../../theme';
import { formatCount } from '../../../utils';
import { useGoals } from '../../goals/useGoals';
import {
  estimateSportTargetCalories,
  FITNESS_LEVEL_ORDER,
  FITNESS_LEVEL_SPECS,
  formatPaceRangeForUnit,
  formatSportDistanceSummary,
  getFitnessLevelSpec,
  type FitnessLevel,
} from '../fitnessLevels';
import { useProfile } from '../useProfile';

export function ProfileScreen() {
  const { colors, spacing, radius, typography, themeMode, setThemeMode } = useTheme();
  const rootNavigation = useNavigation<NavigationProp<RootStackParamList>>();
  const insets = useSafeAreaInsets();
  const signOut = useAuthStore(state => state.signOut);
  const distanceUnit = useSettingsStore(state => state.distanceUnit);
  const { profile, loading: profileLoading, refresh, updateProfile, deleteAccount } = useProfile();
  const { list: goalsQuery, update: updateGoal } = useGoals();

  const [displayName, setDisplayName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [avatarError, setAvatarError] = useState(false);
  const [heightCm, setHeightCm] = useState('');
  const [weightKg, setWeightKg] = useState('');
  const [gender, setGender] = useState<'male' | 'female' | 'other' | 'prefer_not_to_say'>('male');
  const [fitnessLevel, setFitnessLevel] = useState<FitnessLevel>('intermediate');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const selectedLevelSpec = getFitnessLevelSpec(fitnessLevel);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName || '');
      setBirthDate(profile.birthDate || '');
      setAvatarUrl(profile.avatarUrl || '');
      setAvatarError(false);
      setHeightCm(profile.heightCm ? String(profile.heightCm) : '');
      setWeightKg(profile.weightKg ? String(profile.weightKg) : '');
      if (profile.gender) setGender(profile.gender as any);
      if (profile.fitnessLevel) setFitnessLevel(profile.fitnessLevel as any);
    }
  }, [profile]);

  // Helper to normalize decimal input with comma or dot (e.g. "65,5" -> "65.5")
  const normalizeNumber = (str: string) => str.replace(',', '.').trim();

  // Compute BMI locally for instantaneous feedback
  const computeBmi = () => {
    const cleanH = normalizeNumber(heightCm);
    const cleanW = normalizeNumber(weightKg);
    const h = parseFloat(cleanH);
    const w = parseFloat(cleanW);
    if (!h || !w || h <= 0) return null;
    const hM = h / 100.0;
    const val = w / (hM * hM);
    return Math.round(val * 10) / 10;
  };

  const currentBmi = computeBmi();

  const getBmiCategory = (bmi: number | null) => {
    if (!bmi) return { label: 'Chưa có dữ liệu', color: colors.textMuted };
    if (bmi < 18.5) return { label: 'Thiếu cân', color: colors.warning };
    if (bmi < 24.9) return { label: 'Bình thường (Lý tưởng)', color: colors.success };
    if (bmi < 29.9) return { label: 'Thừa cân', color: colors.warning };
    return { label: 'Béo phì', color: colors.danger };
  };

  const handleSave = async () => {
    const cleanH = normalizeNumber(heightCm);
    const cleanW = normalizeNumber(weightKg);
    const h = parseFloat(cleanH);
    const w = parseFloat(cleanW);

    if (cleanH && (isNaN(h) || h < 50 || h > 260)) {
      Alert.alert('Lỗi', 'Chiều cao phải từ 50cm đến 260cm');
      return;
    }
    if (cleanW && (isNaN(w) || w < 20 || w > 400)) {
      Alert.alert('Lỗi', 'Cân nặng phải từ 20kg đến 400kg');
      return;
    }

    const cleanBirthDate = birthDate.trim();
    if (cleanBirthDate) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanBirthDate) || isNaN(Date.parse(cleanBirthDate))) {
        Alert.alert('Lỗi', 'Ngày sinh phải đúng định dạng yyyy-MM-dd (ví dụ 2000-05-15)');
        return;
      }
      if (cleanBirthDate > new Date().toISOString().slice(0, 10)) {
        Alert.alert('Lỗi', 'Ngày sinh không được ở tương lai');
        return;
      }
    }

    const cleanAvatarUrl = avatarUrl.trim();
    if (cleanAvatarUrl && !/^https?:\/\/\S+$/i.test(cleanAvatarUrl)) {
      Alert.alert('Lỗi', 'URL ảnh đại diện phải bắt đầu bằng http:// hoặc https://');
      return;
    }

    setSaving(true);
    try {
      const targetLevelSpec = getFitnessLevelSpec(fitnessLevel);
      await updateProfile({
        displayName: displayName.trim(),
        birthDate: cleanBirthDate || undefined,
        heightCm: cleanH ? h : undefined,
        weightKg: cleanW ? w : undefined,
        gender,
        fitnessLevel: targetLevelSpec.key,
        avatarUrl: cleanAvatarUrl || undefined,
      });

      const activeDailyStepGoal = goalsQuery.data?.find(
        g => g.type === 'DAILY_STEPS' && g.enabled,
      );
      let stepGoalSynced = false;
      if (
        activeDailyStepGoal &&
        Math.round(activeDailyStepGoal.targetValue) !== targetLevelSpec.dailyStepGoal
      ) {
        try {
          await updateGoal.mutateAsync({
            id: activeDailyStepGoal.id,
            request: {
              type: activeDailyStepGoal.type,
              targetValue: targetLevelSpec.dailyStepGoal,
              startsOn: activeDailyStepGoal.startsOn,
              endsOn: activeDailyStepGoal.endsOn,
              enabled: true,
            },
          });
          stepGoalSynced = true;
        } catch (goalErr) {
          console.warn('Could not sync active step goal with fitness level:', goalErr);
        }
      }

      Notification.setDailyStepGoal?.(targetLevelSpec.dailyStepGoal).catch(() => {});
      await refresh();

      Alert.alert(
        'Thành công',
        stepGoalSynced
          ? `Đã lưu mức "${targetLevelSpec.label}" (${targetLevelSpec.tierBadge}) và tự động cập nhật mục tiêu bước ngày thành ${targetLevelSpec.dailyStepGoal.toLocaleString('vi-VN')} bước.`
          : `Đã lưu thông tin hồ sơ (${targetLevelSpec.tierBadge} – ${targetLevelSpec.label}).`,
      );
    } catch (err: any) {
      Alert.alert('Lỗi', err.message || 'Không thể lưu hồ sơ.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      'Xác nhận xóa tài khoản',
      'Hành động này sẽ xóa vĩnh viễn dữ liệu tài khoản của bạn bao gồm lịch sử bài tập và mục tiêu. Bạn có chắc chắn muốn tiếp tục?',
      [
        { text: 'Hủy', style: 'cancel' },
        {
          text: 'Xóa vĩnh viễn',
          style: 'destructive',
          onPress: async () => {
            setDeleting(true);
            try {
              await deleteAccount();
              await signOut();
            } catch {
              Alert.alert('Lỗi', 'Không thể xóa tài khoản. Vui lòng thử lại sau.');
            } finally {
              setDeleting(false);
            }
          },
        },
      ]
    );
  };

  if (profileLoading && !profile) {
    return <Loading message="Đang tải thông tin hồ sơ..." />;
  }

  const bmiInfo = getBmiCategory(currentBmi);

  return (
    <SafeAreaView edges={['top']} style={[styles.container, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          style={[styles.container, { backgroundColor: colors.background }]}
          contentContainerStyle={{
            padding: spacing.md,
            paddingBottom: Math.max(insets.bottom, spacing.xl),
          }}>
      {/* Avatar & Header */}
      <View style={[styles.header, { marginVertical: spacing.lg }]}>
        <View style={[styles.avatarBadge, { backgroundColor: colors.primary }]}>
          {avatarUrl.trim() && !avatarError ? (
            <Image
              source={{ uri: avatarUrl.trim() }}
              style={styles.avatarImage}
              onError={() => setAvatarError(true)}
            />
          ) : (
            <Text style={[styles.avatarText, { color: colors.onPrimary }]}>
              {displayName ? displayName.charAt(0).toUpperCase() : 'U'}
            </Text>
          )}
        </View>
        <Text style={[typography.heading, { color: colors.text }]}>
          {displayName || 'Người dùng FitSense'}
        </Text>
        <Text style={[typography.caption, { color: colors.textMuted, marginTop: 2 }]}>
          {profile?.email || '—'}
        </Text>
      </View>

      {/* Real-time BMI Card */}
      <Card style={[styles.bmiCard, { marginBottom: spacing.md }]}>
        <View style={styles.bmiRow}>
          <View>
            <Text style={[typography.caption, { color: colors.textMuted }]}>Chỉ số khối cơ thể (BMI)</Text>
            <Text style={[typography.title, tabularNums, { color: colors.text, marginVertical: spacing.xs }]}>
              {currentBmi !== null ? currentBmi : '--'}
            </Text>
          </View>
          <View style={styles.bmiCategoryContainer}>
            <Text style={[typography.label, { color: bmiInfo.color }]}>
              {bmiInfo.label}
            </Text>
            <Text style={[typography.caption, { color: colors.textMuted, marginTop: 2 }]}>
              {currentBmi ? (currentBmi < 18.5 ? '< 18.5' : currentBmi <= 24.9 ? '18.5 - 24.9' : currentBmi <= 29.9 ? '25.0 - 29.9' : '>= 30.0') : 'Cần nhập chiều cao & cân nặng'}
            </Text>
          </View>
        </View>
      </Card>

      {/* Edit Form */}
      <Card style={[styles.formCard, { marginBottom: spacing.md, gap: spacing.sm }]}>
        <Text style={[typography.heading, { color: colors.text, marginBottom: spacing.xs }]}>
          Thông tin thể chất
        </Text>

        <Input
          label="Họ và tên"
          value={displayName}
          onChangeText={setDisplayName}
          placeholder="Nhập họ và tên"
        />

        <Input
          label="Ngày sinh (yyyy-MM-dd)"
          value={birthDate}
          onChangeText={setBirthDate}
          placeholder="2000-05-15"
          autoCapitalize="none"
        />

        <Input
          label="URL ảnh đại diện (tùy chọn)"
          value={avatarUrl}
          onChangeText={(text) => {
            setAvatarUrl(text);
            setAvatarError(false);
          }}
          placeholder="https://example.com/avatar.jpg"
          autoCapitalize="none"
          keyboardType="url"
        />

        <View style={[styles.twoCol, { gap: spacing.md }]}>
          <View style={styles.col}>
            <Input
              label="Chiều cao (cm)"
              value={heightCm}
              onChangeText={setHeightCm}
              keyboardType="numeric"
              placeholder="175"
            />
          </View>
          <View style={styles.col}>
            <Input
              label="Cân nặng (kg)"
              value={weightKg}
              onChangeText={setWeightKg}
              keyboardType="numeric"
              placeholder="70"
            />
          </View>
        </View>

        {/* Gender Selection */}
        <Text style={[typography.label, { color: colors.textMuted, marginTop: spacing.xs }]}>Giới tính</Text>
        <View style={[styles.pillRow, { gap: spacing.sm }]}>
          {(['male', 'female', 'other'] as const).map((g) => (
            <Pressable
              key={g}
              accessibilityRole="button"
              accessibilityState={{ selected: gender === g }}
              style={({ pressed }) => [
                styles.pill,
                {
                  borderRadius: radius.md,
                  borderColor: gender === g ? colors.primary : colors.border,
                  backgroundColor: gender === g ? colors.primaryMuted : colors.surface,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
              onPress={() => setGender(g)}
            >
              <Text
                style={[
                  typography.caption,
                  { color: gender === g ? colors.primary : colors.text, fontWeight: gender === g ? '700' : '400' },
                ]}
              >
                {g === 'male' ? 'Nam' : g === 'female' ? 'Nữ' : 'Khác'}
              </Text>
            </Pressable>
          ))}
        </View>

        {/* Fitness Level */}
        <Text style={[typography.label, { color: colors.textMuted, marginTop: spacing.xs }]}>
          Mức độ vận động &amp; chế độ tập
        </Text>
        <View style={[styles.pillRow, { gap: spacing.sm }]}>
          {FITNESS_LEVEL_ORDER.map((lvl) => {
            const spec = FITNESS_LEVEL_SPECS[lvl];
            const selected = fitnessLevel === lvl;
            return (
              <Pressable
                key={lvl}
                accessibilityRole="button"
                accessibilityLabel={`${spec.tierBadge}: ${spec.label}`}
                accessibilityState={{ selected }}
                hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
                style={({ pressed }) => [
                  styles.levelPill,
                  {
                    borderRadius: radius.md,
                    borderColor: selected ? colors.primary : colors.border,
                    backgroundColor: selected ? colors.primaryMuted : colors.surface,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}
                onPress={() => setFitnessLevel(lvl)}
              >
                <Text
                  style={[
                    typography.caption,
                    {
                      color: selected ? colors.primary : colors.textMuted,
                      fontWeight: '700',
                      fontSize: 11,
                    },
                  ]}
                >
                  Cấp {spec.tierNumber}
                </Text>
                <Text
                  numberOfLines={1}
                  style={[
                    typography.caption,
                    {
                      color: selected ? colors.primary : colors.text,
                      fontWeight: selected ? '700' : '500',
                    },
                  ]}
                >
                  {spec.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Live Fitness Tier Breakdown Card */}
        <View
          style={[
            styles.levelPreviewBox,
            {
              backgroundColor: colors.surfaceAlt,
              borderColor: colors.primary,
              borderRadius: radius.md,
              padding: spacing.sm,
              gap: spacing.xs,
            },
          ]}
        >
          <View style={styles.levelHeaderRow}>
            <Text style={[typography.label, { color: colors.primary }]}>
              {selectedLevelSpec.tierBadge}
            </Text>
            <View
              style={[
                styles.intensityBadge,
                {
                  backgroundColor: colors.primaryMuted,
                  borderRadius: radius.pill,
                },
              ]}
            >
              <Text style={[typography.caption, { color: colors.primary, fontWeight: '700', fontSize: 11 }]}>
                {selectedLevelSpec.intensityLabel}
              </Text>
            </View>
          </View>

          <Text style={[typography.caption, { color: colors.textMuted }]}>
            {selectedLevelSpec.description}
          </Text>

          <View style={[styles.levelMetricsGrid, { gap: spacing.xs, marginTop: 2 }]}>
            <View style={[styles.levelMetricBox, { backgroundColor: colors.surface, borderRadius: radius.sm, padding: spacing.xs }]}>
              <View style={styles.levelMetricTitleRow}>
                <Footprints size={12} color={colors.primary} strokeWidth={2} />
                <Text style={[typography.caption, { color: colors.textMuted, fontSize: 11 }]}>Bước/ngày</Text>
              </View>
              <Text style={[typography.label, tabularNums, { color: colors.text }]}>
                {formatCount(selectedLevelSpec.dailyStepGoal)}
              </Text>
            </View>

            <View style={[styles.levelMetricBox, { backgroundColor: colors.surface, borderRadius: radius.sm, padding: spacing.xs }]}>
              <View style={styles.levelMetricTitleRow}>
                <Flame size={12} color={colors.warning} strokeWidth={2} />
                <Text style={[typography.caption, { color: colors.textMuted, fontSize: 11 }]}>Calo/ngày</Text>
              </View>
              <Text style={[typography.label, tabularNums, { color: colors.text }]}>
                ~{selectedLevelSpec.dailyCaloriesHint} kcal
              </Text>
            </View>

            <View style={[styles.levelMetricBox, { backgroundColor: colors.surface, borderRadius: radius.sm, padding: spacing.xs }]}>
              <View style={styles.levelMetricTitleRow}>
                <Activity size={12} color={colors.primary} strokeWidth={2} />
                <Text style={[typography.caption, { color: colors.textMuted, fontSize: 11 }]}>Mỗi tuần</Text>
              </View>
              <Text style={[typography.label, tabularNums, { color: colors.text }]}>
                {selectedLevelSpec.weeklySessions} buổi · {selectedLevelSpec.recommendedDurationMin}p
              </Text>
            </View>
          </View>

          <View style={{ marginTop: 4, gap: 4 }}>
            <Text style={[typography.caption, { color: colors.text, fontWeight: '600' }]}>
              Chỉ tiêu từng môn ở {selectedLevelSpec.label}:
            </Text>
            {(['WALKING', 'RUNNING', 'CYCLING'] as const).map(sport => {
              const plan = selectedLevelSpec.sportPlans[sport];
              const parsedWeight = parseFloat(normalizeNumber(weightKg));
              const estWeight = Number.isFinite(parsedWeight) && parsedWeight > 20 ? parsedWeight : profile?.weightKg;
              const estKcal = estimateSportTargetCalories(plan, estWeight);
              return (
                <View
                  key={sport}
                  style={[
                    styles.sportPlanRow,
                    { backgroundColor: colors.surface, borderRadius: radius.sm },
                  ]}
                >
                  <Text style={[typography.caption, { color: colors.primary, fontWeight: '700' }]}>
                    {plan.label}
                  </Text>
                  <Text style={[typography.caption, tabularNums, { color: colors.textMuted }]}>
                    {formatSportDistanceSummary(plan, distanceUnit)} · ~{estKcal} kcal · {plan.targetDurationMin}p
                  </Text>
                </View>
              );
            })}
            <Text style={[typography.caption, { color: colors.primary, fontSize: 11, marginTop: 2 }]}>
              Khi bấm Lưu thay đổi, mục tiêu bước mỗi ngày (nếu đang bật) sẽ tự cập nhật thành {formatCount(selectedLevelSpec.dailyStepGoal)} bước.
            </Text>
          </View>
        </View>

        <Button
          title="Lưu thay đổi"
          onPress={handleSave}
          loading={saving}
          style={{ marginTop: spacing.sm }}
        />
      </Card>

      {/* Theme Settings (Instant ThemeProvider Switch) */}
      <Card style={{ marginBottom: spacing.md, gap: spacing.sm }}>
        <Text style={[typography.label, { color: colors.text }]}>
          Giao diện
        </Text>
        <View style={[styles.pillRow, { gap: spacing.sm, marginBottom: 0 }]}>
          {(
            [
              { mode: 'dark', label: 'Tối', Icon: Moon },
              { mode: 'light', label: 'Sáng', Icon: Sun },
              { mode: 'system', label: 'Hệ thống', Icon: Smartphone },
            ] as const
          ).map(({ mode, label, Icon }) => {
            const isSelected = themeMode === mode;
            const iconColor = isSelected ? colors.primary : colors.textMuted;
            return (
              <Pressable
                key={mode}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                onPress={() => setThemeMode?.(mode)}
                style={({ pressed }) => [
                  styles.pill,
                  styles.themePill,
                  {
                    gap: spacing.xs,
                    borderRadius: radius.md,
                    borderColor: isSelected ? colors.primary : colors.border,
                    backgroundColor: isSelected ? colors.primaryMuted : colors.surface,
                    opacity: pressed ? 0.85 : 1,
                  },
                ]}>
                <Icon size={16} color={iconColor} strokeWidth={2} />
                <Text
                  style={[
                    typography.caption,
                    {
                      color: isSelected ? colors.primary : colors.text,
                      fontWeight: isSelected ? '700' : '400',
                    },
                  ]}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </Card>

      {/* App Settings & Tools */}
      <Card style={{ marginBottom: spacing.md, gap: spacing.sm }}>
        <Button
          title="Cài đặt ứng dụng & Đơn vị đo"
          variant="secondary"
          onPress={() => rootNavigation.navigate('Settings')}
        />
        <Button
          title="Hộp thư thông báo (Realtime)"
          variant="secondary"
          onPress={() => rootNavigation.navigate('NotificationsInbox')}
        />
        <Button
          title="Cài đặt thông báo & Nhắc nhở"
          variant="secondary"
          onPress={() => rootNavigation.navigate('NotificationSettings')}
        />
        <Button
          title="Quản trị hệ thống (Admin)"
          variant="ghost"
          onPress={() => rootNavigation.navigate('AdminPanel')}
        />
        <Button
          title="Hướng dẫn & Giới thiệu FitSense"
          variant="ghost"
          onPress={() => rootNavigation.navigate('HelpAbout')}
        />
      </Card>

      {/* Account Actions */}
      <Card style={{ gap: spacing.sm }}>
        <Button
          title="Đăng xuất"
          variant="secondary"
          onPress={async () => {
            await syncManager.syncNow().catch(() => {});
            useTodayActivity.getState().reset();
            await signOut();
          }}
        />

        <Button
          title="Xóa tài khoản vĩnh viễn"
          variant="danger"
          loading={deleting}
          onPress={handleDeleteAccount}
        />
      </Card>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    paddingBottom: 40,
  },
  header: {
    alignItems: 'center',
  },
  avatarBadge: {
    width: 72,
    height: 72,
    borderRadius: 36,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
    overflow: 'hidden',
  },
  avatarImage: {
    width: 72,
    height: 72,
  },
  avatarText: {
    fontSize: 28,
    fontWeight: '700',
  },
  bmiCard: {},
  bmiRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  bmiCategoryContainer: {
    alignItems: 'flex-end',
  },
  formCard: {},
  twoCol: {
    flexDirection: 'row',
  },
  col: {
    flex: 1,
  },
  pillRow: {
    flexDirection: 'row',
    marginBottom: 8,
  },
  pill: {
    flex: 1,
    minHeight: 44,
    justifyContent: 'center',
    paddingVertical: 10,
    borderWidth: 1,
    alignItems: 'center',
  },
  themePill: {
    flexDirection: 'row',
  },
  levelPill: {
    flex: 1,
    minHeight: 52,
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderWidth: 1,
    gap: 2,
  },
  levelPreviewBox: {
    borderWidth: 1,
  },
  levelHeaderRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  intensityBadge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  levelMetricsGrid: {
    flexDirection: 'row',
  },
  levelMetricBox: {
    flex: 1,
    gap: 2,
  },
  levelMetricTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  sportPlanRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
});
