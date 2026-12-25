import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class UpdateRolePermissionsDto {
  @ApiProperty({ type: [String], description: 'List of permission codes to assign' })
  @IsArray()
  @ArrayUnique()
  @IsString({ each: true })
  permissionCodes!: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  requireMfa?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  recommendMfa?: boolean;

  @ApiProperty({ description: 'Mandatory audit reason' })
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  reason!: string;
}
