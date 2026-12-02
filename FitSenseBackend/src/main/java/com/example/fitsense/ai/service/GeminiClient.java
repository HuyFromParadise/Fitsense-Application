package com.example.fitsense.ai.service;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * Lightweight HTTP client for Google Gemini generateContent API.
 * Returns {@link Optional#empty()} when unconfigured or unreachable so callers can degrade gracefully.
 */
@Slf4j
@Component
public class GeminiClient {

    private static final Duration CONNECT_TIMEOUT = Duration.ofSeconds(5);
    private static final Duration REQUEST_TIMEOUT = Duration.ofSeconds(18);

    private final String apiKey;
    private final String model;
    private final String baseUrl;
    private final JsonMapper jsonMapper;
    private final HttpClient httpClient;

    public GeminiClient(
            JsonMapper jsonMapper,
            @Value("${ai.gemini.api-key:}") String apiKey,
            @Value("${ai.gemini.model:gemini-2.5-flash}") String model,
            @Value("${ai.gemini.base-url:https://generativelanguage.googleapis.com/v1beta}") String baseUrl
    ) {
        this.jsonMapper = jsonMapper;
        this.apiKey = apiKey != null ? apiKey.trim() : "";
        this.model = StringUtils.hasText(model) ? model.trim() : "gemini-2.5-flash";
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
        try {
            String endpoint = String.format("%s/models/%s:generateContent?key=%s", baseUrl, model, apiKey);
            Map<String, Object> bodyMap = Map.of(
                    "contents", List.of(Map.of(
                            "role", "user",
                            "parts", List.of(Map.of("text", prompt))
                    )),
                    "generationConfig", Map.of(
                            "temperature", 0.5,
                            "maxOutputTokens", 700
                    )
            );
            String payload = jsonMapper.writeValueAsString(bodyMap);

            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(endpoint))
                    .timeout(REQUEST_TIMEOUT)
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(payload))
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                log.warn("Gemini API returned HTTP {}", response.statusCode());
                return Optional.empty();
            }

            JsonNode root = jsonMapper.readTree(response.body());
            JsonNode textNode = root.path("candidates").path(0)
                    .path("content").path("parts").path(0).path("text");
            if (textNode.isMissingNode() || !StringUtils.hasText(textNode.asString())) {
                return Optional.empty();
            }
            return Optional.of(textNode.asString().trim());
        } catch (InterruptedException ie) {
            Thread.currentThread().interrupt();
            log.warn("Gemini request interrupted: {}", ie.getMessage());
            return Optional.empty();
        } catch (Exception ex) {
            log.warn("Gemini request failed: {}", ex.getMessage());
            return Optional.empty();
        }
    }
}
