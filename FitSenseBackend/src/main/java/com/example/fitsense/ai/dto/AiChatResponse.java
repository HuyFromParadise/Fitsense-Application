package com.example.fitsense.ai.dto;

import java.time.Instant;
import java.util.List;
import lombok.Builder;

@Builder
public record AiChatResponse(
        String reply,
        List<String> suggestions,
        String source,
        MetricsSnapshot metricsSnapshot,
        Instant generatedAt
) {
    @Builder
    public record MetricsSnapshot(
            int todaySteps,
            double todayDistanceKm,
            double todayCalories,
            Double bmi,
            String fitnessLevel
    ) {}
}
