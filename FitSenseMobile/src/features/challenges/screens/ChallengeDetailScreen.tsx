import { useRoute } from '@react-navigation/native';
import { FlashList } from '@shopify/flash-list';
import { Award, RefreshCw, Trophy, Users } from 'lucide-react-native';
import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTheme } from '../../../app/providers/ThemeProvider';
import { Button, Card, EmptyState, Loading } from '../../../components/common';
import { useAuthStore } from '../../../stores/useAuthStore';
import { formatDistanceByUnit, useSettingsStore } from '../../../stores/useSettingsStore';
import { tabularNums } from '../../../theme';
import { challengesApi } from '../challengesApi';
import type { ChallengeItem, ChallengeParticipant } from '../types';

const LeaderboardRow = memo(function LeaderboardRow({
  item,
  index,
  targetSteps,
  isSelf,
  distanceUnit,
}: {
  item: ChallengeParticipant;
  index: number;
  targetSteps: number;
  isSelf: boolean;
  distanceUnit: 'km' | 'mi';
}) {
  const { colors, radius, spacing, typography } = useTheme();
  const pct = Math.min(100, Math.round((item.steps / Math.max(1, targetSteps)) * 100));

  return (
    <Card
      style={{
        marginBottom: spacing.xs,
        borderColor: isSelf ? colors.primary : colors.border,
        backgroundColor: isSelf ? colors.surfaceAlt : colors.surface,
      }}>
      <View style={styles.leaderRow}>
        <View
          style={[
            styles.rankBadge,
            {
              backgroundColor: index < 3 ? colors.primaryMuted : colors.surfaceAlt,
              borderRadius: radius.pill,
            },
          ]}>
          <Text
            style={[
              typography.label,
              tabularNums,
              { color: index < 3 ? colors.primary : colors.textMuted },
            ]}>
            #{index + 1}
          </Text>
        </View>

        <View style={{ flex: 1 }}>
          <Text style={[typography.label, { color: colors.text }]}>
            {item.displayName} {isSelf ? '(Bạn)' : ''}
          </Text>
          <Text style={[typography.caption, tabularNums, { color: colors.textMuted }]}>
            {formatDistanceByUnit(item.distanceKm * 1000, distanceUnit)} · {pct}% mục tiêu
          </Text>
        </View>

        <Text style={[typography.heading, tabularNums, { color: colors.primary }]}>
          {item.steps.toLocaleString('vi-VN')}
        </Text>
      </View>
    </Card>
  );
});

export function ChallengeDetailScreen() {
  const { colors, spacing, typography } = useTheme();
  const route = useRoute<any>();
  const challengeId: string = route.params?.challengeId ?? '';
  const currentUid = useAuthStore(s => s.user?.uid);
  const distanceUnit = useSettingsStore(s => s.distanceUnit);

  const [challenge, setChallenge] = useState<ChallengeItem | null>(null);
  const [participants, setParticipants] = useState<ChallengeParticipant[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    if (!challengeId) {
      setLoading(false);
      return;
    }

    const unsubChallenge = challengesApi.subscribeChallengeDetail(
      challengeId,
      data => {
        setChallenge(data);
        setLoading(false);
      },
      () => setLoading(false),
    );

    const unsubLeaderboard = challengesApi.subscribeLeaderboard(
      challengeId,
      list => setParticipants(list),
    );

    return () => {
      unsubChallenge();
      unsubLeaderboard();
    };
  }, [challengeId]);

  const hasJoined = useMemo(
    () => Boolean(currentUid && participants.some(p => p.uid === currentUid)),
    [currentUid, participants],
  );

  const handleJoinOrSync = useCallback(async () => {
    if (!challengeId) return;
    setSyncing(true);
    try {
      const res = await challengesApi.joinOrSyncChallenge(challengeId);
      Alert.alert(
        res.joinedNew ? 'Đã tham gia thử thách!' : 'Đã đồng bộ bước chân!',
        `Thành tích hiện tại của bạn: ${res.steps.toLocaleString('vi-VN')} bước.`,
      );
    } catch (err: any) {
      Alert.alert('Lỗi đồng bộ', err?.message ?? 'Không thể cập nhật thử thách lúc này.');
    } finally {
      setSyncing(false);
    }
  }, [challengeId]);

  if (loading) {
    return <Loading message="Đang tải bảng xếp hạng..." />;
  }

  if (!challenge) {
    return (
      <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]}>
        <EmptyState
          title="Không tìm thấy thử thách"
          message="Thử thách có thể đã bị xóa hoặc bạn không còn quyền truy cập."
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]} edges={['bottom']}>
      <FlashList
        data={participants}
        keyExtractor={item => item.uid}
        contentContainerStyle={{ padding: spacing.md, paddingBottom: spacing.xl }}
        ListHeaderComponent={
          <View style={{ marginBottom: spacing.md, gap: spacing.sm }}>
            <Card style={{ gap: spacing.xs }}>
              <View style={[styles.titleRow, { gap: spacing.xs }]}>
                <Trophy size={20} color={colors.primary} />
                <Text style={[typography.title, { color: colors.text, flex: 1 }]}>
                  {challenge.title}
                </Text>
              </View>

              {challenge.description ? (
                <Text style={[typography.body, { color: colors.textMuted }]}>
                  {challenge.description}
                </Text>
              ) : null}

              <View style={[styles.statsRow, { marginTop: spacing.xs, gap: spacing.md }]}>
                <View style={[styles.statPill, { gap: 4 }]}>
                  <Award size={15} color={colors.primary} />
                  <Text style={[typography.label, tabularNums, { color: colors.text }]}>
                    {challenge.targetSteps.toLocaleString('vi-VN')} bước
                  </Text>
                </View>
                <View style={[styles.statPill, { gap: 4 }]}>
                  <Users size={15} color={colors.textMuted} />
                  <Text style={[typography.caption, tabularNums, { color: colors.textMuted }]}>
                    {challenge.participantCount} thành viên
                  </Text>
                </View>
              </View>

              <Text style={[typography.caption, { color: colors.textMuted }]}>
                Thời gian: {challenge.startDate} → {challenge.endDate} · Tạo bởi {challenge.creatorName}
              </Text>

              <Button
                title={hasJoined ? 'Đồng bộ bước hôm nay' : 'Tham gia thử thách ngay'}
                loading={syncing}
                onPress={handleJoinOrSync}
                style={{ marginTop: spacing.xs }}
              />
            </Card>

            <View style={[styles.titleRow, { gap: spacing.xs, marginTop: spacing.xs }]}>
              <RefreshCw size={15} color={colors.primary} />
              <Text style={[typography.heading, { color: colors.text }]}>
                Bảng xếp hạng Realtime
              </Text>
            </View>
          </View>
        }
        renderItem={({ item, index }) => (
          <LeaderboardRow
            item={item}
            index={index}
            targetSteps={challenge.targetSteps}
            isSelf={item.uid === currentUid}
            distanceUnit={distanceUnit}
          />
        )}
        ListEmptyComponent={
          <EmptyState
            title="Chưa có người ghi điểm"
            message="Hãy bấm Tham gia thử thách để trở thành người dẫn đầu bảng xếp hạng!"
          />
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  statPill: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  leaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rankBadge: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
