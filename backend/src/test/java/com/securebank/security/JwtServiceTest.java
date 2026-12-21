package com.securebank.security;

import com.securebank.config.SecureBankProperties;
import io.jsonwebtoken.JwtException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class JwtServiceTest {

    private static final String SECRET = "dGVzdC1zZWNyZXQta2V5LWZvci1zZWN1cmViYW5rLXVuaXQtdGVzdHMtb25seS0xMjM0NTY3ODkw";
    private static final Instant NOW = Instant.parse("2026-06-15T06:30:00Z");

    private SecureBankProperties properties;

    @BeforeEach
    void setUp() {
        properties = new SecureBankProperties();
        properties.getJwt().setSecret(SECRET);
        properties.getJwt().setExpirationMs(Duration.ofMinutes(60).toMillis());
    }

    private JwtService serviceAt(Instant instant) {
        return new JwtService(properties, Clock.fixed(instant, ZoneOffset.UTC));
    }

    @Test
    void generatedTokenCarriesTheEmailAndValidates() {
        JwtService jwt = serviceAt(NOW);
        String token = jwt.generateToken("priya@securebank.dev", Map.of("role", "CUSTOMER"));
        assertThat(jwt.extractEmail(token)).isEqualTo("priya@securebank.dev");
        assertThat(jwt.isValid(token, "priya@securebank.dev")).isTrue();
        assertThat(jwt.expiryFromNow()).isEqualTo(NOW.plus(Duration.ofMinutes(60)));
    }

    @Test
    void tokenForAnotherUserIsInvalid() {
        JwtService jwt = serviceAt(NOW);
        String token = jwt.generateToken("priya@securebank.dev", Map.of());
        assertThat(jwt.isValid(token, "rahul@securebank.dev")).isFalse();
    }

    @Test
    void expiredTokenIsRejected() {
        String token = serviceAt(NOW).generateToken("priya@securebank.dev", Map.of());
        JwtService later = serviceAt(NOW.plus(Duration.ofMinutes(61)));
        assertThat(later.isValid(token, "priya@securebank.dev")).isFalse();
        assertThatThrownBy(() -> later.extractEmail(token)).isInstanceOf(JwtException.class);
    }

    @Test
    void tamperedTokenIsRejected() {
        JwtService jwt = serviceAt(NOW);
        String token = jwt.generateToken("priya@securebank.dev", Map.of());
        String tampered = token.substring(0, token.length() - 4) + (token.endsWith("AAAA") ? "BBBB" : "AAAA");
        assertThat(jwt.isValid(tampered, "priya@securebank.dev")).isFalse();
    }

    @Test
    void tokenSignedWithDifferentKeyIsRejected() {
        String token = serviceAt(NOW).generateToken("priya@securebank.dev", Map.of());
        SecureBankProperties other = new SecureBankProperties();
        other.getJwt().setSecret("YW5vdGhlci1zZWNyZXQta2V5LWZvci1zZWN1cmViYW5rLXRlc3RzLTEyMzQ1Njc4OTAxMg==");
        JwtService otherService = new JwtService(other, Clock.fixed(NOW, ZoneOffset.UTC));
        assertThat(otherService.isValid(token, "priya@securebank.dev")).isFalse();
    }

    @Test
    void rejectsShortSecrets() {
        properties.getJwt().setSecret("c2hvcnQ=");
        assertThatThrownBy(() -> serviceAt(NOW)).isInstanceOf(IllegalStateException.class);
    }
}
