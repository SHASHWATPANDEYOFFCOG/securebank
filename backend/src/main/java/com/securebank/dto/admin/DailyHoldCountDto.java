package com.securebank.dto.admin;

import java.time.LocalDate;

public record DailyHoldCountDto(LocalDate date, String label, long held, long cancelled, long released) {
}
