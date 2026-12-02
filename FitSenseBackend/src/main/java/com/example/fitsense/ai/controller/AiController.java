package com.example.fitsense.ai.controller;

import com.example.fitsense.ai.dto.AiChatRequest;
import com.example.fitsense.ai.dto.AiChatResponse;
import com.example.fitsense.ai.dto.AiInsightsResponse;
import com.example.fitsense.ai.service.AiService;
import com.example.fitsense.common.response.ApiResponse;
import com.example.fitsense.common.security.AuthenticatedUser;
import com.example.fitsense.common.security.CurrentUser;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/ai")
@RequiredArgsConstructor
@Tag(name = "AI Coach & Insights", description = "Personalized AI fitness coaching and predictive analytics")
@SecurityRequirement(name = "bearerAuth")
public class AiController {

    private final AiService aiService;

    @PostMapping("/chat")
    @Operation(summary = "Chat with FitSense AI Coach grounded in user telemetry")
    public ApiResponse<AiChatResponse> chat(
            @AuthenticatedUser CurrentUser authUser,
            @Valid @RequestBody AiChatRequest request
    ) {
        return ApiResponse.ok(aiService.chat(authUser, request));
    }

    @GetMapping("/insights")
    @Operation(summary = "Get AI summary, trend comparison, and goal completion prediction")
    public ApiResponse<AiInsightsResponse> insights(
            @AuthenticatedUser CurrentUser authUser,
            @RequestParam(defaultValue = "weekly") String period,
            @RequestParam(required = false) String timezoneId
    ) {
        return ApiResponse.ok(aiService.getInsights(authUser, period, timezoneId));
    }
}
