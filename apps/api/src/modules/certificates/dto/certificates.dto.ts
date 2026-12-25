import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

export class RevokeCertificateDto {
  @ApiProperty({ description: 'Mandatory audit reason for revoking certificate' })
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  reason!: string;
}
