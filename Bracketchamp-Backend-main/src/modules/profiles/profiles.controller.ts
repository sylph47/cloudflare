import { Controller, Get, Post, Put, Body, Param, UseGuards, Req, UnauthorizedException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth } from '@nestjs/swagger';
import { AuthGuard } from '../auth/auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { ProfilesService } from './profiles.service';
import { User } from '@prisma/client';
import { CreatePlayerProfileDto, UpdatePlayerProfileDto } from './dto/player-profile.dto';
import { CreateOrganizerProfileDto, UpdateOrganizerProfileDto } from './dto/organizer-profile.dto';
import { CreateOfficialProfileDto, UpdateOfficialProfileDto } from './dto/official-profile.dto';

@ApiTags('Profiles')
@ApiBearerAuth()
@Controller('profile')
export class ProfilesController {
  constructor(private readonly profilesService: ProfilesService) {}

  @Get('me')
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Get every profile owned by the authenticated user' })
  @ApiResponse({ status: 200, description: 'User profiles retrieved successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async getMyProfiles(@CurrentUser() user: User) {
    if (!user) {
      throw new UnauthorizedException('Authenticated user not found in the local database.');
    }
    return this.profilesService.getUserProfiles(user.id);
  }

  @Get('player/me')
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Get unified shared Player Profile (identity, connected accounts, games played, teams, tournament history)' })
  @ApiResponse({ status: 200, description: 'Unified player profile retrieved successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async getMyPlayerProfile(@CurrentUser() user: User) {
    if (!user) {
      throw new UnauthorizedException('Authenticated user not found in the local database.');
    }
    return this.profilesService.getUnifiedPlayerProfile(user.id);
  }

  @Get('player/public/:idOrUsername')
  @ApiOperation({ summary: 'Get public player profile by ID or username' })
  @ApiResponse({ status: 200, description: 'Player profile retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Player profile not found' })
  async getPublicPlayer(@Param('idOrUsername') idOrUsername: string) {
    return this.profilesService.getPlayerProfileByIdOrUsername(idOrUsername);
  }

  @Get('organizer/public/:idOrOrg')
  @ApiOperation({ summary: 'Get public organizer profile by ID or name' })
  @ApiResponse({ status: 200, description: 'Organizer profile retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Organizer profile not found' })
  async getPublicOrganizer(@Param('idOrOrg') idOrOrg: string) {
    return this.profilesService.getOrganizerProfileByIdOrOrg(idOrOrg);
  }

  @Post('player')
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Create player profile' })
  @ApiResponse({ status: 201, description: 'Player profile created successfully' })
  @ApiResponse({ status: 400, description: 'Bad Request' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 409, description: 'Player profile already exists' })
  async createPlayer(@CurrentUser() user: User, @Body() dto: CreatePlayerProfileDto) {
    if (!user) {
      throw new UnauthorizedException('Authenticated user not found in the local database.');
    }
    return this.profilesService.createPlayerProfile(user.id, dto);
  }

  @Put('player')
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Update player profile' })
  @ApiResponse({ status: 200, description: 'Player profile updated successfully' })
  @ApiResponse({ status: 400, description: 'Bad Request' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 404, description: 'Player profile not found' })
  async updatePlayer(@CurrentUser() user: User, @Body() dto: UpdatePlayerProfileDto) {
    if (!user) {
      throw new UnauthorizedException('Authenticated user not found in the local database.');
    }
    return this.profilesService.updatePlayerProfile(user.id, dto);
  }

  @Post('organizer')
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Create organizer profile' })
  @ApiResponse({ status: 201, description: 'Organizer profile created successfully' })
  @ApiResponse({ status: 400, description: 'Bad Request' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 409, description: 'Organizer profile already exists' })
  async createOrganizer(@CurrentUser() user: User, @Body() dto: CreateOrganizerProfileDto) {
    if (!user) {
      throw new UnauthorizedException('Authenticated user not found in the local database.');
    }
    return this.profilesService.createOrganizerProfile(user.id, dto);
  }

  @Put('organizer')
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Update organizer profile' })
  @ApiResponse({ status: 200, description: 'Organizer profile updated successfully' })
  @ApiResponse({ status: 400, description: 'Bad Request' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 404, description: 'Organizer profile not found' })
  async updateOrganizer(@CurrentUser() user: User, @Body() dto: UpdateOrganizerProfileDto) {
    if (!user) {
      throw new UnauthorizedException('Authenticated user not found in the local database.');
    }
    return this.profilesService.updateOrganizerProfile(user.id, dto);
  }

  @Post('official')
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Create official profile' })
  @ApiResponse({ status: 201, description: 'Official profile created successfully' })
  @ApiResponse({ status: 400, description: 'Bad Request' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 409, description: 'Official profile already exists' })
  async createOfficial(@CurrentUser() user: User, @Body() dto: CreateOfficialProfileDto) {
    if (!user) {
      throw new UnauthorizedException('Authenticated user not found in the local database.');
    }
    return this.profilesService.createOfficialProfile(user.id, dto);
  }

  @Put('official')
  @UseGuards(AuthGuard)
  @ApiOperation({ summary: 'Update official profile' })
  @ApiResponse({ status: 200, description: 'Official profile updated successfully' })
  @ApiResponse({ status: 400, description: 'Bad Request' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 404, description: 'Official profile not found' })
  async updateOfficial(@CurrentUser() user: User, @Body() dto: UpdateOfficialProfileDto) {
    if (!user) {
      throw new UnauthorizedException('Authenticated user not found in the local database.');
    }
    return this.profilesService.updateOfficialProfile(user.id, dto);
  }
}
