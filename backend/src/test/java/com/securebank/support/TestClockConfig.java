package com.securebank.support;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;

import java.time.Instant;

@TestConfiguration
public class TestClockConfig {

    /** Midday in India (06:30 UTC = 12:00 IST), so ODD_HOURS never fires by accident. */
    public static final Instant START = Instant.parse("2026-06-15T06:30:00Z");

    @Bean
    @Primary
    public MutableClock testClock() {
        return new MutableClock(START);
    }
}
