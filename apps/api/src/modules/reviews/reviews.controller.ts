import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PortalType } from '@prisma/client';
import { RateLimit } from '../../common/throttler/redis-throttler.guard';
import {
  AllowedPortals,
  CurrentUser,
  Public,
  RequirePermissions,
  Roles,
} from '../auth/decorators/auth.decorators';
import type { AuthenticatedUser } from '../auth/interfaces/auth-user.interface';
import {
  CreateCourseReviewDto,
  CreateInstructorRatingDto,
  ListReviewsQueryDto,
  ModerateReviewDto,
} from './dto/reviews.dto';
import { ReviewsService } from './reviews.service';

@ApiTags('Reviews & Instructor Ratings')
@Controller('reviews')
export class ReviewsController {
  constructor(private readonly reviewsService: ReviewsService) {}

  @Public()
  @Get('public/courses/:courseId')
  @ApiOperation({ summary: 'Public approved course reviews and average rating' })
  listPublicCourseReviews(
    @Param('courseId', new ParseUUIDPipe({ version: '4' })) courseId: string,
    @Query() query: ListReviewsQueryDto,
  ) {
    return this.reviewsService.listPublicCourseReviews(courseId, query);
  }

  @Public()
  @Get('public/instructors/:instructorId')
  @ApiOperation({ summary: 'Public approved instructor ratings and average score' })
  listPublicInstructorRatings(
    @Param('instructorId', new ParseUUIDPipe({ version: '4' })) instructorId: string,
    @Query() query: ListReviewsQueryDto,
  ) {
    return this.reviewsService.listPublicInstructorRatings(instructorId, query);
  }

  @Get('courses/:courseId/me')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.CLIENTS)
  @ApiOperation({ summary: 'Check review eligibility and fetch own course review' })
  getMyCourseReview(
    @Param('courseId', new ParseUUIDPipe({ version: '4' })) courseId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.reviewsService.getMyCourseReview(courseId, user);
  }

  @Put('courses/:courseId/me')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.CLIENTS)
  @RateLimit({ limit: 10, windowSeconds: 60, scope: 'user' })
  @ApiOperation({
    summary: 'Create or update own 1-5 star course review (enrolled with progress only)',
  })
  upsertMyCourseReview(
    @Param('courseId', new ParseUUIDPipe({ version: '4' })) courseId: string,
    @Body() dto: CreateCourseReviewDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.reviewsService.upsertMyCourseReview(courseId, dto, user);
  }

  @Post('courses/:courseId')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.CLIENTS)
  @RateLimit({ limit: 10, windowSeconds: 60, scope: 'user' })
  @ApiOperation({
    summary: 'Submit a 1-5 star course review (enrolled students with progress only, no duplicates)',
  })
  createCourseReview(
    @Param('courseId', new ParseUUIDPipe({ version: '4' })) courseId: string,
    @Body() dto: CreateCourseReviewDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.reviewsService.createCourseReview(courseId, dto, user);
  }

  @Post('instructors/:instructorId')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.CLIENTS)
  @ApiOperation({ summary: 'Rate an instructor after course enrollment or session attendance' })
  createInstructorRating(
    @Param('instructorId', new ParseUUIDPipe({ version: '4' })) instructorId: string,
    @Body() dto: CreateInstructorRatingDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.reviewsService.createInstructorRating(instructorId, dto, user);
  }

  @Get('instructors/me')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.INSTRUCTORS)
  @Roles('INSTRUCTOR')
  @ApiOperation({ summary: 'View own average score and approved reviews (Instructors Portal)' })
  listMyRatings(@CurrentUser() user: AuthenticatedUser, @Query() query: ListReviewsQueryDto) {
    return this.reviewsService.listMyInstructorApprovedRatings(user, query);
  }

  @Get('admin')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'SUPPORT_AGENT')
  @RequirePermissions('reviews:moderate')
  @ApiOperation({ summary: 'List course reviews and instructor ratings for moderation (Admin Portal)' })
  listAdminReviews(@Query() query: ListReviewsQueryDto) {
    return this.reviewsService.listAdminReviews(query);
  }

  @Patch('admin/courses/:reviewId')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'SUPPORT_AGENT')
  @RequirePermissions('reviews:moderate')
  @ApiOperation({ summary: 'Approve or hide a course review' })
  moderateCourseReview(
    @Param('reviewId', new ParseUUIDPipe({ version: '4' })) reviewId: string,
    @Body() dto: ModerateReviewDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.reviewsService.moderateCourseReview(reviewId, dto, user);
  }

  @Patch('admin/instructors/:ratingId')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'SUPPORT_AGENT')
  @RequirePermissions('reviews:moderate')
  @ApiOperation({ summary: 'Approve or hide an instructor rating' })
  moderateInstructorRating(
    @Param('ratingId', new ParseUUIDPipe({ version: '4' })) ratingId: string,
    @Body() dto: ModerateReviewDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.reviewsService.moderateInstructorRating(ratingId, dto, user);
  }
}
