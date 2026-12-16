import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Res,
  UnauthorizedException,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { User } from '@prisma/client';
import { Response } from 'express';
import { AuthGuard } from '../auth/auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { UploadedImageFile, UploadsService } from './uploads.service';

const MAX_AVATAR_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

@ApiTags('Uploads')
@Controller('uploads')
export class UploadsController {
  constructor(
    @Inject(UploadsService) private readonly uploadsService: UploadsService,
  ) {}

  @Post('avatar')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Upload an authenticated user player profile avatar image' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: {
        file: {
          type: 'string',
          format: 'binary',
        },
      },
    },
  })
  @ApiResponse({ status: 201, description: 'Avatar image validated and uploaded successfully' })
  @ApiResponse({ status: 400, description: 'Invalid image content, MIME type, or file size' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 503, description: 'Avatar storage not configured on server' })
  @UseInterceptors(
    FileInterceptor('file', {
      limits: {
        fileSize: MAX_AVATAR_UPLOAD_BYTES,
        files: 1,
      },
    }),
  )
  async uploadAvatar(
    @CurrentUser() user: User,
    @UploadedFile() file: UploadedImageFile,
  ) {
    if (!user) {
      throw new UnauthorizedException('Authenticated user not found.');
    }
    return this.uploadsService.uploadPlayerAvatar(user.id, file);
  }

  @Get('avatars/:userId/:filename')
  @ApiOperation({ summary: 'Serve a previously uploaded player avatar image' })
  @ApiParam({ name: 'userId', type: 'string' })
  @ApiParam({ name: 'filename', type: 'string' })
  @ApiResponse({ status: 200, description: 'Avatar binary image stream' })
  @ApiResponse({ status: 404, description: 'Avatar not found' })
  async getAvatar(
    @Param('userId') userId: string,
    @Param('filename') filename: string,
    @Res() res: Response,
  ) {
    const { buffer, mimeType } = await this.uploadsService.readLocalAvatar(
      userId,
      filename,
    );
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Length', String(buffer.length));
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    return res.status(HttpStatus.OK).send(buffer);
  }
}
