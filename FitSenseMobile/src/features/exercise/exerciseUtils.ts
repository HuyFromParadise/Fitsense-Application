import { ExerciseType } from './types';

export const EXERCISE_TYPE_META: Record<
  ExerciseType,
  { label: string; icon: string; met: number; color: string }
> = {
  WALKING: { label: 'Đi bộ', icon: '🚶', met: 3.5, color: '#10B981' },
  RUNNING: { label: 'Chạy bộ', icon: '🏃', met: 8.5, color: '#FF6B00' },
  CYCLING: { label: 'Đạp xe', icon: '🚴', met: 7.5, color: '#F59E0B' },
};

export function haversineMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export const MIN_CALORIE_DISTANCE_METERS = 10;

export function calculateCalories(
  type: ExerciseType,
  durationSeconds: number,
  weightKg: number | null | undefined = 70,
  distanceM = 0
): number {
  const safeDistM = Number.isFinite(distanceM) ? Math.max(0, distanceM) : 0;
  if (safeDistM < MIN_CALORIE_DISTANCE_METERS || durationSeconds <= 0) {
    return 0;
  }

  const safeWeight = weightKg && weightKg > 20 ? weightKg : 70;
  const avgSpeedMps = safeDistM / durationSeconds;

  let factorPerKgKm = 0.65;
  switch (type) {
    case 'WALKING':
      if (avgSpeedMps < 1.2) {
        factorPerKgKm = 0.55;
      } else if (avgSpeedMps < 1.65) {
        factorPerKgKm = 0.65;
      } else {
        factorPerKgKm = 0.78;
      }
      break;
    case 'RUNNING':
      if (avgSpeedMps < 1.8) {
        factorPerKgKm = 0.65;
      } else if (avgSpeedMps < 3.0) {
        factorPerKgKm = 1.0;
      } else if (avgSpeedMps < 3.8) {
        factorPerKgKm = 1.08;
      } else {
        factorPerKgKm = 1.16;
      }
      break;
    case 'CYCLING':
      if (avgSpeedMps < 4.5) {
        factorPerKgKm = 0.38;
      } else if (avgSpeedMps < 6.5) {
        factorPerKgKm = 0.48;
      } else if (avgSpeedMps < 8.5) {
        factorPerKgKm = 0.58;
      } else {
        factorPerKgKm = 0.68;
      }
      break;
  }

  const kcal = (safeDistM / 1000) * safeWeight * factorPerKgKm;
  return Math.round(kcal * 10) / 10;
}

export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) {
    return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}

export function formatDistanceKm(meters: number): string {
  return (meters / 1000).toFixed(2);
}

export function formatDistanceValue(meters: number, unit: 'km' | 'mi' = 'km'): string {
  if (!isFinite(meters) || meters < 0) return '0.00';
  const divisor = unit === 'mi' ? 1609.344 : 1000;
  return (meters / divisor).toFixed(2);
}

export function formatPace(secPerKm: number | null | undefined): string {
  if (!secPerKm || !isFinite(secPerKm) || secPerKm <= 0 || secPerKm > 3600) {
    return "--'--\"";
  }
  const mins = Math.floor(secPerKm / 60);
  const secs = Math.floor(secPerKm % 60);
  return `${mins}'${String(secs).padStart(2, '0')}"`;
}

export function formatPaceForUnit(
  secPerKm: number | null | undefined,
  unit: 'km' | 'mi' = 'km',
): string {
  if (!secPerKm || !isFinite(secPerKm) || secPerKm <= 0) {
    return "--'--\"";
  }
  const converted = unit === 'mi' ? secPerKm * 1.609344 : secPerKm;
  return formatPace(converted);
}

export function formatSpeedKmh(mps: number | null | undefined): string {
  if (!mps || !isFinite(mps) || mps < 0) return '0.0';
  return (mps * 3.6).toFixed(1);
}

export function formatSpeedForUnit(
  mps: number | null | undefined,
  unit: 'km' | 'mi' = 'km',
): string {
  if (!mps || !isFinite(mps) || mps < 0) return '0.0';
  const factor = unit === 'mi' ? 2.236936 : 3.6;
  return (mps * factor).toFixed(1);
}

export function formatDateTime(isoString: string): string {
  try {
    const d = new Date(isoString);
    return d.toLocaleDateString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return isoString;
  }
}
