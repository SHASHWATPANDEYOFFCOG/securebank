package com.securebank.service;

import com.securebank.dto.scam.ScamReportDto;
import com.securebank.dto.scam.ScamReportRequest;
import com.securebank.dto.scam.ScamReportResult;

import java.util.List;

public interface ScamReportService {

    ScamReportResult report(ScamReportRequest request, String email);

    List<ScamReportDto> getMyReports(String email);
}
