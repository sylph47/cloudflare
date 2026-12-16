import { Controller, Get, Header, HttpCode, HttpStatus, VERSION_NEUTRAL } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse } from '@nestjs/swagger';
import { DeepLinkService } from './deep-link.service';

@ApiTags('Mobile App Links Infrastructure')
@Controller({
  version: VERSION_NEUTRAL,
})
export class WellKnownController {
  constructor(private readonly deepLinkService: DeepLinkService) {}

  @Get('.well-known/assetlinks.json')
  @HttpCode(HttpStatus.OK)
  @Header('Content-Type', 'application/json')
  @Header('Cache-Control', 'public, max-age=86400')
  @ApiOperation({ summary: 'Android App Links verification manifest' })
  @ApiResponse({ status: 200, description: 'Android Digital Asset Links JSON' })
  getAndroidAssetLinks() {
    return this.deepLinkService.getAndroidAssetLinks();
  }

  @Get('.well-known/apple-app-site-association')
  @HttpCode(HttpStatus.OK)
  @Header('Content-Type', 'application/json')
  @Header('Cache-Control', 'public, max-age=86400')
  @ApiOperation({ summary: 'iOS Universal Links verification manifest' })
  @ApiResponse({ status: 200, description: 'Apple App Site Association JSON' })
  getAppleAppSiteAssociation() {
    return this.deepLinkService.getAppleAppSiteAssociation();
  }

  @Get('apple-app-site-association')
  @HttpCode(HttpStatus.OK)
  @Header('Content-Type', 'application/json')
  @Header('Cache-Control', 'public, max-age=86400')
  @ApiOperation({ summary: 'iOS Universal Links legacy root manifest' })
  @ApiResponse({ status: 200, description: 'Apple App Site Association JSON' })
  getAppleAppSiteAssociationRoot() {
    return this.deepLinkService.getAppleAppSiteAssociation();
  }
}
