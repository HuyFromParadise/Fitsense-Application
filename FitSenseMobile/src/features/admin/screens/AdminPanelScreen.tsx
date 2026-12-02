import { Activity, KeyRound, Send, Server, ShieldCheck } from 'lucide-react-native';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTheme } from '../../../app/providers/ThemeProvider';
import { Button, Card, Input, MetricTile } from '../../../components/common';
import { fetchHealth, type HealthStatus } from '../../../services/api/health';
import { adminApi, type AdminOverviewResponse } from '../adminApi';

export function AdminPanelScreen() {
  const { colors, spacing, typography } = useTheme();
  const [adminKey, setAdminKey] = useState('');
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [healthLatencyMs, setHealthLatencyMs] = useState<number | null>(null);
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [loadingHealth, setLoadingHealth] = useState(false);
  const [loadingOverview, setLoadingOverview] = useState(false);
  const [triggeringReport, setTriggeringReport] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleCheckHealth = async () => {
    setLoadingHealth(true);
    setErrorMessage(null);
    const start = Date.now();
    try {
      const res = await fetchHealth();
      setHealth(res);
      setHealthLatencyMs(Date.now() - start);
      setStatusMessage('Backend đang hoạt động ổn định.');
    } catch (err: any) {
      setErrorMessage(err?.message ?? 'Không thể kiểm tra /api/health');
    } finally {
      setLoadingHealth(false);
    }
  };

  const handleFetchOverview = async () => {
    if (!adminKey.trim()) {
      setErrorMessage('Vui lòng nhập X-Admin-Key để truy cập số liệu hệ thống.');
      return;
    }
    setLoadingOverview(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const data = await adminApi.getOverview(adminKey);
      setOverview(data);
      setStatusMessage('Đã tải thống kê quản trị mới nhất.');
    } catch (err: any) {
      setErrorMessage(err?.message ?? 'Admin key không hợp lệ hoặc bị từ chối.');
    } finally {
      setLoadingOverview(false);
    }
  };

  const handleTriggerWeeklyReport = async () => {
    if (!adminKey.trim()) {
      setErrorMessage('Vui lòng nhập X-Admin-Key trước khi kích hoạt báo cáo tuần.');
      return;
    }
    setTriggeringReport(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await adminApi.triggerWeeklyReport(adminKey);
      setStatusMessage(`Đã kích hoạt gửi báo cáo tuần thành công (${res.reportsSent} báo cáo).`);
    } catch (err: any) {
      setErrorMessage(err?.message ?? 'Không thể kích hoạt báo cáo tuần.');
    } finally {
      setTriggeringReport(false);
    }
  };

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]} edges={['bottom']}>
      <ScrollView
        contentContainerStyle={{ padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl }}>
        {/* Health Check Card */}
        <Card>
          <View style={[styles.rowTitle, { gap: spacing.xs, marginBottom: spacing.sm }]}>
            <Server size={18} color={colors.primary} strokeWidth={2.2} />
            <Text style={[typography.heading, { color: colors.text }]}>
              Sức khỏe Backend (/api/health)
            </Text>
          </View>
          {health ? (
            <View style={{ gap: 4, marginBottom: spacing.sm }}>
              <Text style={[typography.body, { color: colors.success }]}>
                Trạng thái: {health.status} ({healthLatencyMs ?? 0}ms)
              </Text>
              <Text style={[typography.caption, { color: colors.textMuted }]}>
                Service: {health.service} · Auth Mode: {health.authMode}
              </Text>
              <Text style={[typography.caption, { color: colors.textMuted }]}>
                Server Time: {health.timestamp}
              </Text>
            </View>
          ) : (
            <Text style={[typography.body, { color: colors.textMuted, marginBottom: spacing.sm }]}>
              Kiểm tra kết nối API công khai và độ trễ máy chủ Render/Spring Boot.
            </Text>
          )}
          <Button
            title="Ping /api/health"
            variant="secondary"
            loading={loadingHealth}
            onPress={handleCheckHealth}
          />
        </Card>

        {/* Admin Auth + Actions */}
        <Card style={{ gap: spacing.sm }}>
          <View style={[styles.rowTitle, { gap: spacing.xs }]}>
            <KeyRound size={18} color={colors.primary} strokeWidth={2.2} />
            <Text style={[typography.heading, { color: colors.text }]}>Xác thực Quản trị viên</Text>
          </View>
          <Input
            label="X-Admin-Key"
            value={adminKey}
            onChangeText={setAdminKey}
            placeholder="Nhập khóa quản trị hệ thống..."
            secureTextEntry
            autoCapitalize="none"
          />

          <View style={[styles.actionsRow, { gap: spacing.sm }]}>
            <Button
              title="Tải thống kê"
              loading={loadingOverview}
              onPress={handleFetchOverview}
              style={{ flex: 1 }}
            />
            <Button
              title="Gửi báo cáo tuần"
              variant="secondary"
              loading={triggeringReport}
              onPress={handleTriggerWeeklyReport}
              style={{ flex: 1 }}
            />
          </View>

          {errorMessage ? (
            <Text style={[typography.caption, { color: colors.danger }]}>{errorMessage}</Text>
          ) : null}
          {statusMessage ? (
            <Text style={[typography.caption, { color: colors.success }]}>{statusMessage}</Text>
          ) : null}
        </Card>

        {/* Admin Overview Metrics */}
        {overview ? (
          <Card style={{ gap: spacing.sm }}>
            <View style={[styles.rowTitle, { gap: spacing.xs }]}>
              <ShieldCheck size={18} color={colors.success} strokeWidth={2.2} />
              <Text style={[typography.heading, { color: colors.text }]}>
                Tổng quan Toàn hệ thống
              </Text>
            </View>

            <View style={[styles.metricsGrid, { gap: spacing.sm }]}>
              <MetricTile
                label="Người dùng"
                value={overview.totalUsers}
                style={styles.tile}
              />
              <MetricTile
                label="Nhật ký bước"
                value={overview.totalDailyActivities}
                style={styles.tile}
              />
              <MetricTile
                label="Bài tập GPS"
                value={overview.totalExerciseSessions}
                style={styles.tile}
              />
              <MetricTile
                label="Mục tiêu mở"
                value={`${overview.activeGoals}/${overview.totalGoals}`}
                style={styles.tile}
              />
            </View>

            <View style={{ gap: 4, marginTop: spacing.xs }}>
              <Text style={[typography.body, { color: colors.text }]}>
                Firebase Admin: {overview.firebaseActive ? 'Đã kích hoạt' : 'Chế độ Dev'}
              </Text>
              <Text style={[typography.body, { color: colors.text }]}>
                AI Coach Engine: {overview.aiMode}
              </Text>
              <Text style={[typography.caption, { color: colors.textMuted }]}>
                Server Timestamp: {overview.serverTime}
              </Text>
            </View>
          </Card>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

export const adminIcons = { Activity, Send };

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  rowTitle: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  tile: {
    width: '48%',
    minWidth: 140,
  },
});
