package com.securebank.exception;

import com.fasterxml.jackson.annotation.JsonInclude;
import org.springframework.http.HttpStatus;

import java.time.Instant;
import java.util.Map;

/** The single error shape returned by every endpoint. */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record ErrorResponse(
        Instant timestamp,
        int status,
        String error,
        String message,
        String path,
        String code,
        Map<String, String> fieldErrors
) {
    public static ErrorResponse of(HttpStatus status, String message, String path) {
        return new ErrorResponse(Instant.now(), status.value(), status.getReasonPhrase(), message, path, null, null);
    }

    public static ErrorResponse of(HttpStatus status, String message, String path, String code) {
        return new ErrorResponse(Instant.now(), status.value(), status.getReasonPhrase(), message, path, code, null);
    }

    public static ErrorResponse validation(String message, String path, Map<String, String> fieldErrors) {
        HttpStatus status = HttpStatus.BAD_REQUEST;
        return new ErrorResponse(Instant.now(), status.value(), status.getReasonPhrase(), message, path,
                "VALIDATION_FAILED", fieldErrors);
    }
}
