package com.securebank.fraud;

import com.securebank.entity.enums.RiskLevel;

import java.util.List;

/** Combined verdict for one transfer: the capped score, its level and the rules that fired. */
public record RiskResult(int score, RiskLevel level, List<RuleResult> triggeredRules) {
}
