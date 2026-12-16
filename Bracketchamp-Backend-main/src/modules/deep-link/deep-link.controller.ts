import {
  Controller,
  Get,
  Query,
  Param,
  Headers,
  Req,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery, ApiParam } from '@nestjs/swagger';
import { DeepLinkService } from './deep-link.service';

@ApiTags('Deep Linking & Canonical Routing')
@Controller('deep-link')
export class DeepLinkController {
  constructor(private readonly deepLinkService: DeepLinkService) {}

  @Get('resolve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Resolve any canonical URL, slug, or ID to its source entity & SEO metadata' })
  @ApiQuery({ name: 'identifier', required: true, description: 'Slug, UUID, or path fragment to resolve' })
  @ApiQuery({ name: 'type', required: false, description: 'Resource type hint (tournament, team, player, organizer, match)' })
  @ApiResponse({ status: 200, description: 'Deep link successfully resolved with canonical metadata' })
  @ApiResponse({ status: 404, description: 'Resource not found' })
  async resolve(
    @Query('identifier') identifier: string,
    @Query('type') type?: string,
    @Headers('host') host?: string,
  ) {
    return this.deepLinkService.resolveDeepLink(identifier, type, host);
  }

  @Get('slug/:type/:slug')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Lookup entity directly by type and slug' })
  @ApiParam({ name: 'type', description: 'Resource type (tournaments, teams, players, organizers)' })
  @ApiParam({ name: 'slug', description: 'The unique slug or tag' })
  @ApiResponse({ status: 200, description: 'Resource details and canonical share link' })
  @ApiResponse({ status: 404, description: 'Resource not found' })
  async findBySlug(
    @Param('type') type: string,
    @Param('slug') slug: string,
    @Headers('host') host?: string,
  ) {
    return this.deepLinkService.resolveDeepLink(slug, type, host);
  }

  @Get('share/:type/:idOrSlug')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Generate canonical shareable link & OpenGraph meta cards' })
  @ApiParam({ name: 'type', description: 'Resource type' })
  @ApiParam({ name: 'idOrSlug', description: 'Resource ID or slug' })
  @ApiResponse({ status: 200, description: 'Share link payload and social cards' })
  async generateSharePayload(
    @Param('type') type: string,
    @Param('idOrSlug') idOrSlug: string,
    @Headers('host') host?: string,
  ) {
    const resolved = await this.deepLinkService.resolveDeepLink(idOrSlug, type, host);
    return {
      canonicalUrl: resolved.canonicalUrl,
      shareUrl: resolved.shareUrl,
      slug: resolved.slug,
      metadata: resolved.metadata,
      visibility: resolved.visibility,
    };
  }
}
