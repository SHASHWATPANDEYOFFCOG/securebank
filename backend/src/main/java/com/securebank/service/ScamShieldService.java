package com.securebank.service;

import com.securebank.dto.scamshield.RiskPolicyDto;
import com.securebank.dto.scamshield.ScamShieldSummaryDto;

public interface ScamShieldService {

    ScamShieldSummaryDto getSummary(String email);

    RiskPolicyDto getPolicy();
}
