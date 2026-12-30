import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PortalType } from '@prisma/client';
import {
  AllowedPortals,
  CurrentUser,
  Public,
  RequirePermissions,
  Roles,
} from '../auth/decorators/auth.decorators';
import type { AuthenticatedUser } from '../auth/interfaces/auth-user.interface';
import { BooksService } from './books.service';
import { CreateBookDto, ListBooksQueryDto, UpdateBookDto } from './dto/books.dto';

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

  @Get('admin')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR')
  @ApiOperation({ summary: 'Admin list all books including drafts' })
  listAdmin(@Query() query: ListBooksQueryDto) {
    return this.booksService.listAdminBooks(query);
  }

  @Post()
  @ApiBearerAuth()
  @AllowedPortals(PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR')
  @RequirePermissions('books:write')
  @ApiOperation({ summary: 'Upload and register PDF book after magic-bytes validation' })
  create(@Body() dto: CreateBookDto, @CurrentUser() user: AuthenticatedUser) {
    return this.booksService.createBook(dto, user);
  }

  @Patch(':id')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR')
  @ApiOperation({ summary: 'Update book metadata, watermark flag, publish status, or PDF file' })
  update(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @Body() dto: UpdateBookDto,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.booksService.updateBook(id, dto, user);
  }

  @Delete(':id')
  @ApiBearerAuth()
  @AllowedPortals(PortalType.ADMINISTRATION)
  @Roles('SUPER_ADMIN', 'ACADEMY_MANAGER', 'CONTENT_EDITOR')
  @ApiOperation({ summary: 'Delete a book record' })
  remove(
    @Param('id', new ParseUUIDPipe({ version: '4' })) id: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.booksService.deleteBook(id, user);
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
