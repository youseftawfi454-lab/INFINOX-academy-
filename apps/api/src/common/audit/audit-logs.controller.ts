import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { SecuritySeverity } from '@prisma/client';
import { IsEnum, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import { RequirePermissions, Roles } from '../../modules/auth/decorators/auth.decorators';
import { PaginationQueryDto } from '../dto/pagination-query.dto';
import { AuditLogService } from './audit-log.service';

export class ListAuditLogsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Filter audit action code substring' })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  action?: string;

  @ApiPropertyOptional({ description: 'Filter by actor UUID' })
  @IsOptional()
  @IsUUID('4')
  actorId?: string;

  @ApiPropertyOptional({ enum: SecuritySeverity })
  @IsOptional()
  @IsEnum(SecuritySeverity)
  severity?: SecuritySeverity;
}

@ApiTags('Admin Audit Logs')
@ApiBearerAuth()
@Controller('admin/audit-logs')
export class AuditLogsController {
  constructor(private readonly auditLogService: AuditLogService) {}

  @Get()
  @Roles('SUPER_ADMIN')
  @RequirePermissions('audit:read_all')
  @ApiOperation({
    summary: 'Inspect sanitized security & operational audit logs (SUPER_ADMIN only)',
  })
  list(@Query() query: ListAuditLogsQueryDto) {
    return this.auditLogService.listAuditLogs({
      page: query.page,
      limit: query.limit,
      action: query.action,
      actorId: query.actorId,
      severity: query.severity,
    });
  }
}
