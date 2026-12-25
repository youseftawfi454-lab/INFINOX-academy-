import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { PublishStatus, QuestionType } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';

export class CreateQuizDto {
  @ApiProperty()
  @IsUUID()
  courseId!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  moduleId?: string;

  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  titleAr!: string;

  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(200)
  titleEn!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  descriptionAr?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  descriptionEn?: string;

  @ApiProperty({ minimum: 1, maximum: 240 })
  @IsInt()
  @Min(1)
  @Max(240)
  durationMinutes!: number;

  @ApiProperty({ minimum: 0, maximum: 100 })
  @IsInt()
  @Min(0)
  @Max(100)
  passScorePercent!: number;

  @ApiPropertyOptional({ minimum: 1, maximum: 50, nullable: true })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(50)
  maxAttempts?: number | null;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  shuffleQuestions?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  shuffleOptions?: boolean;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  showExplanationsAfter?: boolean;

  @ApiPropertyOptional({ enum: PublishStatus, default: PublishStatus.DRAFT })
  @IsOptional()
  @IsEnum(PublishStatus)
  publishStatus?: PublishStatus;
}

export class QuestionOptionInputDto {
  @ApiProperty()
  @IsInt()
  @Min(1)
  sortOrder!: number;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  labelAr!: string;

  @ApiProperty()
  @IsString()
  @MinLength(1)
  labelEn!: string;

  @ApiProperty()
  @IsBoolean()
  isCorrect!: boolean;
}

export class CreateQuestionDto {
  @ApiProperty()
  @IsInt()
  @Min(1)
  sortOrder!: number;

  @ApiProperty({ enum: QuestionType })
  @IsEnum(QuestionType)
  questionType!: QuestionType;

  @ApiProperty()
  @IsString()
  @MinLength(3)
  promptAr!: string;

  @ApiProperty()
  @IsString()
  @MinLength(3)
  promptEn!: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  explanationAr?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  explanationEn?: string;

  @ApiProperty({ minimum: 1, maximum: 50, default: 1 })
  @IsInt()
  @Min(1)
  @Max(50)
  points!: number;

  @ApiPropertyOptional({
    type: [QuestionOptionInputDto],
    description: 'Required for choice/boolean questions; omitted for ESSAY questions.',
  })
  @ValidateIf((o: CreateQuestionDto) => o.questionType !== QuestionType.ESSAY)
  @IsArray()
  @ArrayMinSize(2)
  @ValidateNested({ each: true })
  @Type(() => QuestionOptionInputDto)
  options?: QuestionOptionInputDto[];
}

export class SubmitAnswerItemDto {
  @ApiProperty()
  @IsUUID()
  questionId!: string;

  @ApiPropertyOptional({ type: [String], default: [] })
  @IsOptional()
  @IsArray()
  @IsUUID('4', { each: true })
  selectedOptionIds?: string[];

  @ApiPropertyOptional({ maxLength: 10000 })
  @IsOptional()
  @IsString()
  @MaxLength(10000)
  essayResponse?: string;
}

export class SubmitQuizAttemptDto {
  @ApiProperty({ type: [SubmitAnswerItemDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SubmitAnswerItemDto)
  answers!: SubmitAnswerItemDto[];
}

export class ListPendingReviewQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  courseId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  quizId?: string;
}

export class GradeEssayItemDto {
  @ApiProperty()
  @IsUUID()
  questionId!: string;

  @ApiProperty({ minimum: 0 })
  @IsInt()
  @Min(0)
  awardedPoints!: number;

  @ApiPropertyOptional({ maxLength: 2000 })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  instructorFeedback?: string;
}

export class GradeAttemptEssaysDto {
  @ApiProperty({ type: [GradeEssayItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => GradeEssayItemDto)
  grades!: GradeEssayItemDto[];
}
