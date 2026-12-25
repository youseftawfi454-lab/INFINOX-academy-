import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Public, RequirePermissions, Roles } from '../auth/decorators/auth.decorators';
import type { AuthenticatedUser } from '../auth/interfaces/auth-user.interface';
import { BooksService } from './books.service';
import { CreateBookDto, ListBooksQueryDto } from './dto/books.dto';

@ApiTags('Books & References Library')
@Controller('books')
export class BooksController {
  constructor(private readonly booksService: BooksService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'List published books without exposing storage keys' })
  list(@Query() query: ListBooksQueryDto) {
    return this.booksService.listBooks(query);
  }

  @Post()
  @ApiBearerAuth()
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR')
  @RequirePermissions('books:write')
  @ApiOperation({ summary: 'Upload and register PDF book after magic-bytes validation' })
  create(@Body() dto: CreateBookDto, @CurrentUser() user: AuthenticatedUser) {
    return this.booksService.createBook(dto, user);
  }

  @Get(':id/access')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Issue short-lived signed URL for watermarked PDF after tier check' })
  getAccess(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.booksService.getSignedAccessUrl(id, user);
  }
}
