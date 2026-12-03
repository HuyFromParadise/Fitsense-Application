import { Flame, Gauge, Route, Zap } from 'lucide-react-native';
import React, { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useTheme } from '../../../app/providers/ThemeProvider';
import { MetricTile } from '../../../components/common';
import { useSettingsStore } from '../../../stores/useSettingsStore';
import { tabularNums } from '../../../theme';
import {
  formatDistanceValue,
  formatDuration,
  formatPaceForUnit,
  formatSpeedForUnit,
} from '../exerciseUtils';

export interface LivePaceReadoutProps {
  elapsedSeconds: number;
  distanceM: number;
  avgPaceSecPerKm: number | null;
  currentSpeedMps: number;
  calories: number;
}

/**
 * Isolated leaf component rendering the 1Hz workout timer and telemetry grid
 * with tabular-nums so digits never jitter during live tracking.
 */
export const LivePaceReadout = memo(function LivePaceReadout({
  elapsedSeconds,
  distanceM,
  avgPaceSecPerKm,
  currentSpeedMps,
  calories,
}: LivePaceReadoutProps) {
  const { colors, spacing, typography } = useTheme();
  const distanceUnit = useSettingsStore((s) => s.distanceUnit);
  const paceUnitLabel = distanceUnit === 'mi' ? '/mi' : '/km';
  const speedUnitLabel = distanceUnit === 'mi' ? 'mph' : 'km/h';

  return (
    <View>
      <View style={[styles.timerContainer, { marginBottom: spacing.sm }]}>
        <Text
          style={[
            typography.caption,
            styles.timerLabel,
            { color: colors.textMuted },
          ]}>
          THỜI GIAN
        </Text>
        <Text style={[styles.timerValue, tabularNums, { color: colors.text }]}>
          {formatDuration(elapsedSeconds)}
        </Text>
      </View>

      <View
        style={[
          styles.metricsGrid,
          { gap: spacing.sm, marginBottom: spacing.md },
        ]}>
        <MetricTile
          icon={<Route size={14} color={colors.primary} strokeWidth={2} />}
          label="Quãng đường"
          value={formatDistanceValue(distanceM, distanceUnit)}
          unit={distanceUnit}
          style={styles.metricCard}
        />
        <MetricTile
          icon={<Gauge size={14} color={colors.primary} strokeWidth={2} />}
          label="Pace TB"
          value={formatPaceForUnit(avgPaceSecPerKm, distanceUnit)}
          unit={paceUnitLabel}
          style={styles.metricCard}
        />
        <MetricTile
          icon={<Zap size={14} color={colors.primary} strokeWidth={2} />}
          label="Tốc độ"
          value={formatSpeedForUnit(currentSpeedMps, distanceUnit)}
          unit={speedUnitLabel}
          style={styles.metricCard}
        />
        <MetricTile
          icon={<Flame size={14} color={colors.primary} strokeWidth={2} />}
          label="Calo"
          value={calories < 10 ? calories.toFixed(1) : calories.toFixed(0)}
          unit="kcal"
          style={styles.metricCard}
        />
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  timerContainer: {
    alignItems: 'center',
  },
  timerLabel: {
    letterSpacing: 1,
  },
  timerValue: {
    fontSize: 38,
    fontWeight: '700',
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  metricCard: {
    width: '48.5%',
  },
});
