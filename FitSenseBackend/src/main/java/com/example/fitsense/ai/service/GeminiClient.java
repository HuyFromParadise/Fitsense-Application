package com.example.fitsense.ai.service;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Lightweight HTTP client for Google Gemini generateContent API.
 * Uses {@code x-goog-api-key}, filters out thinking-only parts, and falls back
 * across active Gemini models if a configured model alias is deprecated (HTTP 404).
 */
@Slf4j
@Component
public class GeminiClient {

    private static final Duration CONNECT_TIMEOUT = Duration.ofSeconds(5);
    private static final Duration REQUEST_TIMEOUT = Duration.ofSeconds(20);
    private static final List<String> FALLBACK_MODELS = List.of(
            "gemini-3.5-flash-lite",
            "gemini-flash-latest",
            "gemini-3.5-flash"
    );

    private final String apiKey;
    private final String model;
    private final String baseUrl;
    private final JsonMapper jsonMapper;
    private final HttpClient httpClient;

    public GeminiClient(
            JsonMapper jsonMapper,
            @Value("${ai.gemini.api-key:}") String apiKey,
            @Value("${ai.gemini.model:gemini-3.5-flash-lite}") String model,
            @Value("${ai.gemini.base-url:https://generativelanguage.googleapis.com/v1beta}") String baseUrl
    ) {
        this.jsonMapper = jsonMapper;
        this.apiKey = apiKey != null ? apiKey.trim() : "";
        this.model = StringUtils.hasText(model) ? model.trim() : "gemini-3.5-flash-lite";
        this.baseUrl = StringUtils.hasText(baseUrl)
                ? baseUrl.trim().replaceAll("/+$", "")
                : "https://generativelanguage.googleapis.com/v1beta";
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(CONNECT_TIMEOUT)
                .build();
    }

    public boolean isConfigured() {
        return StringUtils.hasText(apiKey);
    }

    public Optional<String> generateText(String prompt) {
        if (!isConfigured() || !StringUtils.hasText(prompt)) {
            return Optional.empty();
        }

        Set<String> modelsToTry = new LinkedHashSet<>();
        modelsToTry.add(model);
        modelsToTry.addAll(FALLBACK_MODELS);

        for (String targetModel : new ArrayList<>(modelsToTry)) {
            try {
                String endpoint = String.format("%s/models/%s:generateContent", baseUrl, targetModel);
                Map<String, Object> bodyMap = Map.of(
                        "contents", List.of(Map.of(
                                "role", "user",
                                "parts", List.of(Map.of("text", prompt))
                        )),
                        "generationConfig", Map.of(
                                "temperature", 0.55,
                                "maxOutputTokens", 900
                        )
                );
                String payload = jsonMapper.writeValueAsString(bodyMap);

                HttpRequest request = HttpRequest.newBuilder()
                        .uri(URI.create(endpoint))
                        .timeout(REQUEST_TIMEOUT)
                        .header("Content-Type", "application/json")
                        .header("x-goog-api-key", apiKey)
                        .POST(HttpRequest.BodyPublishers.ofString(payload))
                        .build();

                HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
                if (response.statusCode() == 404) {
                    log.warn("Gemini model '{}' returned HTTP 404, trying fallback model...", targetModel);
                    continue;
                }
                if (response.statusCode() < 200 || response.statusCode() >= 300) {
                    log.warn("Gemini API ({}) returned HTTP {}: {}",
                            targetModel, response.statusCode(), abbreviate(response.body()));
                    return Optional.empty();
                }

                String extracted = extractResponseText(response.body());
                if (StringUtils.hasText(extracted)) {
                    return Optional.of(extracted);
                }
                return Optional.empty();
            } catch (InterruptedException ie) {
                Thread.currentThread().interrupt();
                log.warn("Gemini request interrupted: {}", ie.getMessage());
                return Optional.empty();
            } catch (Exception ex) {
                log.warn("Gemini request ({}) failed: {}", targetModel, ex.getMessage());
                return Optional.empty();
            }
        }
        return Optional.empty();
    }

    private String extractResponseText(String responseBody) throws Exception {
        JsonNode root = jsonMapper.readTree(responseBody);
        JsonNode parts = root.path("candidates").path(0).path("content").path("parts");
        if (!parts.isArray() || parts.isEmpty()) {
            return "";
        }
        String lastAnswer = "";
        for (JsonNode part : parts) {
            if (part.path("thought").asBoolean(false)) {
                continue;
            }
            String text = part.path("text").asString("");
            if (StringUtils.hasText(text)) {
                lastAnswer = text.trim();
            }
        }
        if (StringUtils.hasText(lastAnswer)) {
            return lastAnswer;
        }
        return parts.path(0).path("text").asString("").trim();
    }

    private String abbreviate(String s) {
        if (s == null) return "";
        String clean = s.replaceAll("\\s+", " ").trim();
        return clean.length() <= 240 ? clean : clean.substring(0, 240) + "...";
    }
}
