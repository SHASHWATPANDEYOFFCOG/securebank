package com.securebank.config;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.time.Clock;

@Configuration
@EnableConfigurationProperties(SecureBankProperties.class)
public class AppConfig {

    /** Injected wherever "now" is needed, so time-based rules and schedulers are testable. */
    @Bean
    public Clock clock() {
        return Clock.systemUTC();
    }
}
