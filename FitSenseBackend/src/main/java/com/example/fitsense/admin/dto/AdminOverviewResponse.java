package com.example.fitsense.admin.dto;

import java.time.Instant;
import lombok.Builder;

@Builder
public record AdminOverviewResponse(
        long totalUsers,
        long totalDailyActivities,
        long totalExerciseSessions,
        long totalGoals,
        long activeGoals,
        boolean firebaseActive,
        String aiMode,
        Instant serverTime
) {}
