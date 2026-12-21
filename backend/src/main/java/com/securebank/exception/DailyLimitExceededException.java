package com.securebank.exception;

import org.springframework.http.HttpStatus;

public class DailyLimitExceededException extends BusinessException {

    public DailyLimitExceededException(String message) {
        super(HttpStatus.UNPROCESSABLE_ENTITY, "DAILY_LIMIT_EXCEEDED", message);
    }
}
