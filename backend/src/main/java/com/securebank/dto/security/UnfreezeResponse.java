package com.securebank.dto.security;

public record UnfreezeResponse(int unfrozenAccounts, int stillFrozenByBank, String message) {
}
