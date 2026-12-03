import { useNavigation } from '@react-navigation/native';
import { FlashList } from '@shopify/flash-list';
import { Calendar, Plus, Search, Trophy, Users, X } from 'lucide-react-native';
import React, { memo, useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTheme } from '../../../app/providers/ThemeProvider';
import { Button, Card, EmptyState, Input, Loading } from '../../../components/common';
import { tabularNums } from '../../../theme';
import { todayIsoDate } from '../../../utils/date';
import { challengesApi } from '../challengesApi';
import type { ChallengeItem, ChallengeStatusFilter } from '../types';

const PAGE_SIZE = 20;

const STATUS_FILTERS: Array<{ key: ChallengeStatusFilter; label: string }> = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'ACTIVE', label: 'Đang diễn ra' },
  { key: 'COMPLETED', label: 'Đã kết thúc' },
];

const ChallengeCard = memo(function ChallengeCard({
  item,
  onPress,
}: {
  item: ChallengeItem;
  onPress: () => void;
}) {
  const { colors, radius, spacing, typography } = useTheme();
  const isActive = item.status === 'ACTIVE';

  return (
    <Pressable onPress={onPress}>
      <Card style={{ marginBottom: spacing.sm }}>
        <View style={styles.cardHeader}>
          <View style={[styles.rowGap, { gap: spacing.xs, flex: 1 }]}>
            <Trophy size={18} color={isActive ? colors.primary : colors.textMuted} />
            <Text style={[typography.heading, { color: colors.text, flex: 1 }]} numberOfLines={1}>
              {item.title}
            </Text>
          </View>
          <View
            style={[
              styles.statusBadge,
              {
                backgroundColor: isActive ? colors.primaryMuted : colors.surfaceAlt,
                borderRadius: radius.pill,
              },
            ]}>
            <Text
              style={[
                typography.caption,
                { color: isActive ? colors.primary : colors.textMuted, fontWeight: '600' },
              ]}>
              {isActive ? 'Đang mở' : 'Kết thúc'}
            </Text>
          </View>
        </View>

        {item.description ? (
          <Text
            numberOfLines={2}
            style={[typography.body, { color: colors.textMuted, marginTop: 4 }]}>
            {item.description}
          </Text>
        ) : null}

        <View style={[styles.metaRow, { marginTop: spacing.sm, gap: spacing.md }]}>
          <View style={[styles.rowGap, { gap: 4 }]}>
            <Text style={[typography.label, tabularNums, { color: colors.primary }]}>
              Mục tiêu {item.targetSteps.toLocaleString('vi-VN')} bước
            </Text>
          </View>
          <View style={[styles.rowGap, { gap: 4 }]}>
            <Users size={14} color={colors.textMuted} />
            <Text style={[typography.caption, tabularNums, { color: colors.textMuted }]}>
              {item.participantCount} người
            </Text>
          </View>
          <View style={[styles.rowGap, { gap: 4 }]}>
            <Calendar size={14} color={colors.textMuted} />
            <Text style={[typography.caption, tabularNums, { color: colors.textMuted }]}>
              Hạn {item.endDate}
            </Text>
          </View>
        </View>
      </Card>
    </Pressable>
  );
});

export function ChallengesListScreen() {
  const { colors, radius, spacing, typography } = useTheme();
  const navigation = useNavigation<any>();

  const [statusFilter, setStatusFilter] = useState<ChallengeStatusFilter>('ALL');
  const [searchText, setSearchText] = useState('');
  const [liveItems, setLiveItems] = useState<ChallengeItem[]>([]);
  const [olderItems, setOlderItems] = useState<ChallengeItem[]>([]);
  const [lastCursor, setLastCursor] = useState<any | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const [createVisible, setCreateVisible] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newTargetSteps, setNewTargetSteps] = useState('50000');
  const [newEndDate, setNewEndDate] = useState(() =>
    todayIsoDate(new Date(Date.now() + 7 * 86400_000)),
  );
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    setLoading(true);
    setOlderItems([]);
    setLastCursor(null);

    const unsubscribe = challengesApi.subscribeFirstPage(
      statusFilter,
      PAGE_SIZE,
      (items, cursor, more) => {
        setLiveItems(items);
        setLastCursor(cursor);
        setHasMore(more);
        setLoading(false);
      },
      () => setLoading(false),
    );
    return () => unsubscribe();
  }, [statusFilter]);

  const combinedItems = useMemo(() => {
    const seen = new Set(liveItems.map(i => i.id));
    const all = [...liveItems, ...olderItems.filter(i => !seen.has(i.id))];
    const q = searchText.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      item =>
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.creatorName.toLowerCase().includes(q),
    );
  }, [liveItems, olderItems, searchText]);

  const handleLoadMore = useCallback(async () => {
    if (!lastCursor || !hasMore || loadingMore) return;
    setLoadingMore(true);
    try {
      const next = await challengesApi.fetchOlderPage(statusFilter, lastCursor, PAGE_SIZE);
      setOlderItems(prev => [...prev, ...next.items]);
      setLastCursor(next.lastDoc);
      setHasMore(next.hasMore);
    } finally {
      setLoadingMore(false);
    }
  }, [lastCursor, hasMore, loadingMore, statusFilter]);

  const handleCreateChallenge = async () => {
    const parsedSteps = Number(newTargetSteps);
    if (!newTitle.trim() || newTitle.trim().length < 3) {
      Alert.alert('Thiếu thông tin', 'Vui lòng nhập tên thử thách từ 3 ký tự trở lên.');
      return;
    }
    if (!Number.isFinite(parsedSteps) || parsedSteps < 500 || parsedSteps > 500000) {
      Alert.alert('Số bước không hợp lệ', 'Mục tiêu bước phải nằm trong khoảng 500 - 500.000.');
      return;
    }
    setCreating(true);
    try {
      const challengeId = await challengesApi.createChallenge({
        title: newTitle,
        description: newDesc,
        targetSteps: parsedSteps,
        endDate: newEndDate.trim(),
      });
      setCreateVisible(false);
      setNewTitle('');
      setNewDesc('');
      navigation.navigate('ChallengeDetail', { challengeId });
    } catch (err: any) {
      Alert.alert('Không thể tạo thử thách', err?.message ?? 'Vui lòng thử lại.');
    } finally {
      setCreating(false);
    }
  };

  if (loading) {
    return <Loading message="Đang tải thử thách cộng đồng..." />;
  }

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: colors.background }]} edges={['bottom']}>
      {/* Search + Status Filters + Create Button */}
      <View style={{ paddingHorizontal: spacing.md, paddingTop: spacing.sm, gap: spacing.xs }}>
        <View style={styles.topActionRow}>
          <View
            style={[
              styles.searchBox,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderRadius: radius.md,
              },
            ]}>
            <Search size={16} color={colors.textMuted} />
            <TextInput
              value={searchText}
              onChangeText={setSearchText}
              placeholder="Tìm thử thách hoặc người tạo..."
              placeholderTextColor={colors.textMuted}
              style={[typography.body, { color: colors.text, flex: 1, paddingVertical: 8 }]}
            />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Tạo thử thách mới"
            hitSlop={4}
            onPress={() => setCreateVisible(true)}
            style={[
              styles.addBtn,
              { backgroundColor: colors.primary, borderRadius: radius.md },
            ]}>
            <Plus size={20} color={colors.onPrimary} />
          </Pressable>
        </View>

        <View style={[styles.filterRow, { gap: spacing.xs, marginBottom: spacing.xs }]}>
          {STATUS_FILTERS.map(opt => {
            const active = statusFilter === opt.key;
            return (
              <Pressable
                key={opt.key}
                accessibilityRole="button"
                accessibilityLabel={`Lọc thử thách: ${opt.label}`}
                accessibilityState={{ selected: active }}
                hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
                onPress={() => setStatusFilter(opt.key)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.primary : colors.surface,
                    borderColor: active ? colors.primary : colors.border,
                    borderRadius: radius.pill,
                  },
                ]}>
                <Text
                  style={[
                    typography.label,
                    { color: active ? colors.onPrimary : colors.textMuted },
                  ]}>
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <FlashList
        data={combinedItems}
        keyExtractor={item => item.id}
        contentContainerStyle={{
          paddingHorizontal: spacing.md,
          paddingBottom: spacing.xl,
        }}
        renderItem={({ item }) => (
          <ChallengeCard
            item={item}
            onPress={() => navigation.navigate('ChallengeDetail', { challengeId: item.id })}
          />
        )}
        ListEmptyComponent={
          <EmptyState
            title="Chưa có thử thách nào"
            message="Hãy tạo thử thách bước chân đầu tiên để thi đua cùng cộng đồng FitSense!"
          />
        }
        ListFooterComponent={
          hasMore ? (
            loadingMore ? (
              <ActivityIndicator color={colors.primary} style={{ marginVertical: spacing.md }} />
            ) : (
              <Button
                title="Tải thêm thử thách"
                variant="secondary"
                onPress={handleLoadMore}
                style={{ marginTop: spacing.sm }}
              />
            )
          ) : null
        }
      />

      {/* Create Challenge Modal */}
      <Modal
        visible={createVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setCreateVisible(false)}>
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalBackdrop}>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            bounces={false}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.modalScrollContent}>
            <View
              style={[
                styles.modalSheet,
                {
                  backgroundColor: colors.background,
                  borderColor: colors.border,
                  borderRadius: radius.lg,
                  padding: spacing.lg,
                  gap: spacing.sm,
                },
              ]}>
              <View style={styles.modalHeader}>
                <Text style={[typography.heading, { color: colors.text }]}>Tạo thử thách mới</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Đóng hộp thoại tạo thử thách"
                  onPress={() => setCreateVisible(false)}
                  hitSlop={8}
                  style={styles.modalCloseBtn}>
                  <X size={20} color={colors.textMuted} />
                </Pressable>
              </View>

              <Input
                label="Tên thử thách"
                value={newTitle}
                onChangeText={setNewTitle}
                placeholder="Ví dụ: Tuần lễ 50K bước chân"
                maxLength={100}
              />
              <Input
                label="Mô tả ngắn"
                value={newDesc}
                onChangeText={setNewDesc}
                placeholder="Cùng đi bộ tối thiểu 7.000 bước mỗi ngày!"
                maxLength={300}
              />
              <Input
                label="Mục tiêu (bước)"
                value={newTargetSteps}
                onChangeText={setNewTargetSteps}
                keyboardType="numeric"
              />
              <Input
                label="Ngày kết thúc (YYYY-MM-DD)"
                value={newEndDate}
                onChangeText={setNewEndDate}
                placeholder="2026-12-31"
              />

              <Button
                title="Tạo & Tham gia ngay"
                loading={creating}
                onPress={handleCreateChallenge}
              />
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  topActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    paddingHorizontal: 12,
    gap: 8,
  },
  addBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  chip: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderWidth: 1,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  rowGap: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
  },
  modalScrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 20,
  },
  modalSheet: {
    borderWidth: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalCloseBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
