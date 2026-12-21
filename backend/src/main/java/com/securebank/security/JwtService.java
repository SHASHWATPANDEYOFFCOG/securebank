package com.securebank.security;

import com.securebank.config.SecureBankProperties;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.time.Clock;
import java.time.Instant;
import java.util.Date;
import java.util.Map;

/** Issues and validates HMAC-SHA signed JWT access tokens. */
@Service
public class JwtService {

    private final SecretKey signingKey;
    private final long expirationMs;
    private final Clock clock;

    public JwtService(SecureBankProperties properties, Clock clock) {
        byte[] keyBytes = Decoders.BASE64.decode(properties.getJwt().getSecret());
        if (keyBytes.length < 32) {
            throw new IllegalStateException("securebank.jwt.secret must be at least 256 bits");
        }
        this.signingKey = Keys.hmacShaKeyFor(keyBytes);
        this.expirationMs = properties.getJwt().getExpirationMs();
        this.clock = clock;
    }

    public String generateToken(String email, Map<String, Object> claims) {
        Instant now = clock.instant();
        return Jwts.builder()
                .subject(email)
                .claims(claims)
                .issuer("securebank")
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plusMillis(expirationMs)))
                .signWith(signingKey)
                .compact();
    }

    public Instant expiryFromNow() {
        return clock.instant().plusMillis(expirationMs);
    }

    /** Returns the token's subject (email), or throws {@link JwtException} if the token is invalid or expired. */
    public String extractEmail(String token) {
        return parse(token).getSubject();
    }

    public boolean isValid(String token, String expectedEmail) {
        try {
            Claims claims = parse(token);
            return expectedEmail.equalsIgnoreCase(claims.getSubject());
        } catch (JwtException | IllegalArgumentException ex) {
            return false;
        }
    }

    private Claims parse(String token) {
        return Jwts.parser()
                .verifyWith(signingKey)
                .clock(() -> Date.from(clock.instant()))
                .build()
                .parseSignedClaims(token)
                .getPayload();
    }
}
