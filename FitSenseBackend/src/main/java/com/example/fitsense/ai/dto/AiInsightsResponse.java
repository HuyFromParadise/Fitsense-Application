package com.example.fitsense.ai.dto;

import com.example.fitsense.goal.entity.GoalType;
import java.time.Instant;
import java.util.List;
import lombok.Builder;

@Builder
public record AiInsightsResponse(
        String period,
        String summary,
        String trendAssessment,
        int goalPredictionPercent,
        long projectedTotalSteps,
        RecommendedGoal recommendedGoal,
        List<String> actionTips,
        String source,
        Instant generatedAt
) {
    @Builder
    public record RecommendedGoal(
            GoalType type,
            double targetValue,
            String reason
    ) {}
}
