package com.securebank.mapper;

import com.securebank.dto.admin.AuditLogDto;
import com.securebank.dto.security.SecurityEventDto;
import com.securebank.entity.AuditLog;
import org.mapstruct.Mapper;

@Mapper
public interface AuditLogMapper {

    AuditLogDto toDto(AuditLog log);

    SecurityEventDto toSecurityEvent(AuditLog log);
}
