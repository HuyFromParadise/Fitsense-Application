import { FlashList } from '@shopify/flash-list';
import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import {
  CloudUpload,
  RefreshCw,
  Search,
  WifiOff,
} from 'lucide-react-native';
import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '../../app/providers/ThemeProvider';
import {
  Card,
  EmptyState,
  ErrorState,
  SkeletonLoader,
} from '../../components/common';
import { formatDistanceByUnit, useSettingsStore } from '../../stores/useSettingsStore';
import { toExerciseCreatePayload } from '../../services/sync/exerciseSync';
import { tabularNums } from '../../theme';
import { exerciseApi } from './exerciseApi';
import { exerciseNative } from './exerciseNative';
import {
  EXERCISE_TYPE_META,
  formatDateTime,
  formatDuration,
  formatPace,
} from './exerciseUtils';
import { ExerciseSummary, ExerciseType } from './types';

const DISTANCE_FILTERS: Array<{ label: string; minMeters: number }> = [
  { label: 'Tất cả m', minMeters: 0 },
  { label: '>= 1 km', minMeters: 1000 },
  { label: '>= 3 km', minMeters: 3000 },
  { label: '>= 5 km', minMeters: 5000 },
];

interface ExerciseHistoryScreenProps {
  navigation: any;
}

const ExerciseHistoryRow = memo(function ExerciseHistoryRow({
  item,
  distanceUnit,
  onPress,
}: {
  item: ExerciseSummary;
  distanceUnit: 'km' | 'mi';
  onPress: (item: ExerciseSummary) => void;
}) {
  const { colors, radius, spacing, typography } = useTheme();
  const meta = EXERCISE_TYPE_META[item.type];
  const isPending = item.isLocalOnly || item.syncState === 'PENDING';

  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => onPress(item)}
      style={({ pressed }) => ({
        marginBottom: spacing.md,
        opacity: pressed ? 0.88 : 1,
      })}>
      <Card style={{ padding: spacing.md }}>
        <View style={[styles.itemHeader, { marginBottom: spacing.md }]}>
          <View style={[styles.typeBadge, { gap: spacing.sm }]}>
            <Text style={styles.typeIcon}>{meta.icon}</Text>
            <View>
              <Text style={[typography.heading, { color: meta.color }]}>
                {meta.label}
              </Text>
              <Text
                style={[
                  typography.caption,
                  tabularNums,
                  { color: colors.textMuted, marginTop: 2 },
                ]}>
                {formatDateTime(item.startedAt)}
              </Text>
            </View>
          </View>

          {isPending ? (
            <View
              style={[
                styles.pendingChip,
                {
                  backgroundColor: colors.primaryMuted,
                  borderRadius: radius.pill,
                },
              ]}>
              <Text
                style={[
                  typography.caption,
                  { color: colors.warning, fontWeight: '700' },
                ]}>
                Chưa sync
              </Text>
            </View>
          ) : null}
        </View>

        <View
          style={[
            styles.statsRow,
            { paddingTop: spacing.sm, borderColor: colors.border },
          ]}>
          <View style={styles.statCol}>
            <Text
              style={[
                typography.caption,
                { color: colors.textMuted, marginBottom: 2 },
              ]}>
              Quãng đường
            </Text>
            <Text style={[typography.label, tabularNums, { color: colors.text }]}>
              {formatDistanceByUnit(item.metrics.distanceM, distanceUnit)}
            </Text>
          </View>

          <View style={styles.statCol}>
            <Text
              style={[
                typography.caption,
                { color: colors.textMuted, marginBottom: 2 },
              ]}>
              Thời gian
            </Text>
            <Text style={[typography.label, tabularNums, { color: colors.text }]}>
              {formatDuration(item.metrics.durationSeconds)}
            </Text>
          </View>

          <View style={styles.statCol}>
            <Text
              style={[
                typography.caption,
                { color: colors.textMuted, marginBottom: 2 },
              ]}>
              Pace
            </Text>
            <Text style={[typography.label, tabularNums, { color: colors.text }]}>
              {formatPace(item.metrics.avgPaceSecPerKm)}
            </Text>
          </View>

          <View style={styles.statCol}>
            <Text
              style={[
                typography.caption,
                { color: colors.textMuted, marginBottom: 2 },
              ]}>
              Calo
            </Text>
            <Text style={[typography.label, tabularNums, { color: colors.text }]}>
              {item.metrics.calories.toFixed(0)} kcal
            </Text>
          </View>
        </View>
      </Card>
    </Pressable>
  );
});

export const ExerciseHistoryScreen: React.FC<ExerciseHistoryScreenProps> = ({
  navigation,
}) => {
  const { colors, spacing, radius, typography } = useTheme();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const distanceUnit = useSettingsStore(state => state.distanceUnit);
  const [filterType, setFilterType] = useState<ExerciseType | undefined>(undefined);
  const [searchText, setSearchText] = useState('');
  const [minDistanceM, setMinDistanceM] = useState(0);
  const [localList, setLocalList] = useState<ExerciseSummary[]>([]);
  const [pendingCount, setPendingCount] = useState(0);
  const [syncing, setSyncing] = useState(false);

  const loadLocalSessions = useCallback(async () => {
    try {
      const localRows = await exerciseNative.getLocalExercises(50, 0);
      const pending = localRows.filter(
        r => r.status === 'FINISHED' && r.syncState !== 'SYNCED',
      );
      setPendingCount(pending.length);

      const mapped: ExerciseSummary[] = localRows
        .filter(r => r.status === 'FINISHED')
        .filter(r => !filterType || r.type === filterType)
        .map(r => ({
          id: r.id,
          type: r.type,
          status: r.status,
          startedAt: new Date(r.startedAtMs).toISOString(),
          endedAt: r.endedAtMs ? new Date(r.endedAtMs).toISOString() : null,
          pausedSeconds: Math.floor(r.pausedTotalMs / 1000),
          isLocalOnly: r.syncState !== 'SYNCED',
          syncState: r.syncState,
          metrics: {
            distanceM: r.distanceM,
            durationSeconds: r.durationSeconds,
            avgPaceSecPerKm:
              r.distanceM > 0 ? r.durationSeconds / (r.distanceM / 1000) : null,
            avgSpeedMps: r.durationSeconds > 0 ? r.distanceM / r.durationSeconds : 0,
            calories: r.calories,
          },
        }));
      setLocalList(mapped);
    } catch (err) {
      console.warn('Error loading local exercises:', err);
    }
  }, [filterType]);

  useEffect(() => {
    loadLocalSessions();
  }, [loadLocalSessions]);

  const {
    data: infiniteData,
    isLoading,
    isRefetching,
    isFetchingNextPage,
    hasNextPage,
    fetchNextPage,
    refetch,
    isError,
  } = useInfiniteQuery({
    queryKey: ['exercises', filterType],
    initialPageParam: 0,
    queryFn: ({ pageParam }) => exerciseApi.getExercises(pageParam, 20, filterType),
    getNextPageParam: lastPage => (lastPage.hasNext ? lastPage.page + 1 : undefined),
    retry: 1,
  });

  const handleSyncPending = useCallback(async () => {
    setSyncing(true);
    try {
      const pendingRows = await exerciseNative.getPendingSyncExercises(20);
      let syncedCount = 0;
      for (const row of pendingRows) {
        const pts = await exerciseNative.getLocalExercisePoints(row.id);
        const payload = toExerciseCreatePayload(row, pts);
        await exerciseApi.createExercise({
          id: payload.id,
          type: payload.type,
          status: payload.status,
          startedAt: payload.startedAt,
          endedAt: payload.endedAt,
          pausedSeconds: payload.pausedSeconds,
          gpsPoints: payload.gpsPoints,
          metrics: payload.metrics,
        });
        await exerciseNative.markSessionSynced(row.id);
        syncedCount++;
      }
      if (syncedCount > 0) {
        Alert.alert('Đồng bộ thành công', `Đã đẩy ${syncedCount} buổi tập lên cloud.`);
        await loadLocalSessions();
        queryClient.invalidateQueries({ queryKey: ['exercises'] });
        queryClient.invalidateQueries({ queryKey: ['analytics'] });
      }
    } catch {
      Alert.alert('Chưa thể đồng bộ', 'Vui lòng kiểm tra kết nối mạng và thử lại.');
    } finally {
      setSyncing(false);
    }
  }, [loadLocalSessions, queryClient]);

  const handleRefresh = useCallback(async () => {
    await loadLocalSessions();
    await refetch();
  }, [loadLocalSessions, refetch]);

  const mergedItems = useMemo(() => {
    const remoteItems = infiniteData?.pages.flatMap(p => p.items) || [];
    const remoteIds = new Set(remoteItems.map(it => it.id));
    const localOnly = localList.filter(it => !remoteIds.has(it.id));
    const combined = [...localOnly, ...remoteItems];
    const query = searchText.trim().toLowerCase();

    return combined.filter(item => {
      if (minDistanceM > 0 && item.metrics.distanceM < minDistanceM) {
        return false;
      }
      if (!query) {
        return true;
      }
      const meta = EXERCISE_TYPE_META[item.type];
      const dateStr = formatDateTime(item.startedAt).toLowerCase();
      return (
        meta.label.toLowerCase().includes(query) ||
        item.type.toLowerCase().includes(query) ||
        dateStr.includes(query) ||
        item.startedAt.toLowerCase().includes(query)
      );
    });
  }, [infiniteData?.pages, localList, searchText, minDistanceM]);

  const handleSelectItem = useCallback(
    (item: ExerciseSummary) => {
      navigation.navigate('ExerciseDetail', {
        exerciseId: item.id,
        fallbackSummary: item,
      });
    },
    [navigation],
  );

  const keyExtractor = useCallback((item: ExerciseSummary) => item.id, []);

  const renderItem = useCallback(
    ({ item }: { item: ExerciseSummary }) => (
      <ExerciseHistoryRow
        item={item}
        distanceUnit={distanceUnit}
        onPress={handleSelectItem}
      />
    ),
    [distanceUnit, handleSelectItem],
  );

  const handleEndReached = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage) {
      fetchNextPage();
    }
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  return (
    <SafeAreaView
      edges={['bottom']}
      style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Search Bar */}
      <View
        style={{
          backgroundColor: colors.surface,
          paddingHorizontal: spacing.md,
          paddingTop: spacing.sm,
        }}>
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: spacing.xs,
            backgroundColor: colors.surfaceAlt,
            borderColor: colors.border,
            borderWidth: 1,
            borderRadius: radius.md,
            paddingHorizontal: spacing.sm,
          }}>
          <Search size={16} color={colors.textMuted} />
          <TextInput
            value={searchText}
            onChangeText={setSearchText}
            placeholder="Tìm theo ngày hoặc môn tập..."
            placeholderTextColor={colors.textMuted}
            style={[typography.body, { flex: 1, color: colors.text, paddingVertical: 8 }]}
          />
        </View>
      </View>

      {/* Exercise Type Filter Bar */}
      <View
        style={[
          styles.filterRow,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
            padding: spacing.md,
            gap: spacing.xs,
          },
        ]}>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ selected: !filterType }}
          style={({ pressed }) => [
            styles.filterPill,
            {
              backgroundColor: !filterType ? colors.primary : colors.surfaceAlt,
              borderRadius: radius.pill,
              opacity: pressed ? 0.85 : 1,
            },
          ]}
          onPress={() => setFilterType(undefined)}>
          <Text
            style={[
              typography.caption,
              {
                color: !filterType ? colors.onPrimary : colors.textMuted,
                fontWeight: '700',
              },
            ]}>
            Tất cả
          </Text>
        </Pressable>

        {(['WALKING', 'RUNNING', 'CYCLING'] as ExerciseType[]).map(type => {
          const m = EXERCISE_TYPE_META[type];
          const active = filterType === type;
          return (
            <Pressable
              key={type}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={({ pressed }) => [
                styles.filterPill,
                {
                  backgroundColor: active ? colors.primary : colors.surfaceAlt,
                  borderRadius: radius.pill,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
              onPress={() => setFilterType(type)}>
              <Text
                numberOfLines={1}
                style={[
                  typography.caption,
                  {
                    color: active ? colors.onPrimary : colors.textMuted,
                    fontWeight: '700',
                  },
                ]}>
                {m.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Minimum Distance Filter Chips */}
      <View
        style={{
          flexDirection: 'row',
          backgroundColor: colors.surface,
          borderBottomWidth: 1,
          borderColor: colors.border,
          paddingHorizontal: spacing.md,
          paddingVertical: spacing.xs,
          gap: spacing.xs,
        }}>
        {DISTANCE_FILTERS.map(opt => {
          const active = minDistanceM === opt.minMeters;
          return (
            <Pressable
              key={opt.minMeters}
              onPress={() => setMinDistanceM(opt.minMeters)}
              style={{
                paddingHorizontal: 10,
                paddingVertical: 4,
                borderRadius: radius.pill,
                backgroundColor: active ? colors.primaryMuted : colors.surfaceAlt,
                borderColor: active ? colors.primary : colors.border,
                borderWidth: 1,
              }}>
              <Text
                style={[
                  typography.caption,
                  { color: active ? colors.primary : colors.textMuted, fontWeight: '600' },
                ]}>
                {opt.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Sync Pending Banner */}
      {pendingCount > 0 ? (
        <Pressable
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.syncBanner,
            {
              backgroundColor: colors.primaryMuted,
              borderColor: colors.primary,
              padding: spacing.sm,
              gap: spacing.xs,
              opacity: pressed ? 0.85 : 1,
            },
          ]}
          disabled={syncing}
          onPress={handleSyncPending}>
          {syncing ? (
            <RefreshCw size={14} color={colors.primary} strokeWidth={2.2} />
          ) : (
            <CloudUpload size={14} color={colors.primary} strokeWidth={2.2} />
          )}
          <Text style={[typography.caption, tabularNums, { color: colors.primary, fontWeight: '700' }]}>
            {syncing
              ? 'Đang đồng bộ dữ liệu lên cloud...'
              : `Có ${pendingCount} buổi tập offline. Bấm để đồng bộ ngay!`}
          </Text>
        </Pressable>
      ) : null}

      {/* Offline Info Banner */}
      {isError ? (
        <View
          style={[
            styles.offlineBanner,
            {
              backgroundColor: colors.surfaceAlt,
              paddingVertical: spacing.xs,
              gap: spacing.xs,
            },
          ]}>
          <WifiOff size={14} color={colors.warning} strokeWidth={2} />
          <Text style={[typography.caption, { color: colors.warning }]}>
            Đang hiển thị dữ liệu lưu cục bộ trên máy (Offline mode)
          </Text>
        </View>
      ) : null}

      {isLoading && mergedItems.length === 0 ? (
        <View style={{ padding: spacing.md, gap: spacing.md }}>
          <Card style={{ gap: spacing.sm }}>
            <SkeletonLoader width="50%" height={18} />
            <SkeletonLoader width="100%" height={40} />
          </Card>
          <Card style={{ gap: spacing.sm }}>
            <SkeletonLoader width="45%" height={18} />
            <SkeletonLoader width="100%" height={40} />
          </Card>
        </View>
      ) : (
        <FlashList
          data={mergedItems}
          keyExtractor={keyExtractor}
          renderItem={renderItem}
          onEndReached={handleEndReached}
          onEndReachedThreshold={0.4}
          contentContainerStyle={{
            padding: spacing.md,
            paddingBottom: Math.max(insets.bottom, spacing.md),
          }}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={handleRefresh}
              tintColor={colors.primary}
            />
          }
          ListEmptyComponent={
            isError ? (
              <ErrorState
                message="Không thể tải lịch sử từ máy chủ."
                onRetry={handleRefresh}
              />
            ) : (
              <EmptyState
                title="Chưa có buổi tập nào"
                message="Hãy bắt đầu một buổi chạy bộ hoặc đi bộ để theo dõi lộ trình GPS của bạn!"
              />
            )
          }
          ListFooterComponent={
            isFetchingNextPage ? (
              <View style={{ paddingVertical: spacing.md, alignItems: 'center' }}>
                <ActivityIndicator color={colors.primary} />
              </View>
            ) : undefined
          }
        />
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  filterRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
  },
  filterPill: {
    flex: 1,
    minHeight: 44,
    justifyContent: 'center',
    paddingVertical: 6,
    alignItems: 'center',
  },
  syncBanner: {
    flexDirection: 'row',
    justifyContent: 'center',
    borderBottomWidth: 1,
    alignItems: 'center',
  },
  offlineBanner: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
  },
  itemHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  typeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  typeIcon: {
    fontSize: 28,
  },
  pendingChip: {
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
  },
  statCol: {
    alignItems: 'center',
  },
  paginationRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  pageBtn: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
  },
});
