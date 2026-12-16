import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
} from '@nestjs/swagger';
import { AuthGuard } from '../auth/auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { User } from '@prisma/client';
import { RegistrationsService } from './registrations.service';
import { RegisterPlayerDto } from './dto/register-player.dto';
import { RegisterTeamDto } from './dto/register-team.dto';
import { UpdateRegistrationStatusDto } from './dto/update-registration-status.dto';

@ApiTags('Registrations')
@Controller()
@UseGuards(AuthGuard)
@ApiBearerAuth()
export class RegistrationsController {
  constructor(private readonly registrationsService: RegistrationsService) {}

  @Post('tournaments/:id/register/player')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Register current player for a tournament' })
  @ApiParam({ name: 'id', description: 'The tournament UUID' })
  @ApiResponse({ status: 201, description: 'Player successfully registered' })
  @ApiResponse({ status: 400, description: 'Bad Request' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Profile or timing constraint' })
  @ApiResponse({ status: 409, description: 'Conflict - Duplicate registration' })
  async registerPlayer(
    @Param('id') tournamentId: string,
    @CurrentUser() user: User,
    @Body() dto: RegisterPlayerDto
  ) {
    return this.registrationsService.registerPlayer(tournamentId, user.id, dto);
  }

  @Post('tournaments/:id/register/team')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Register a team for a tournament (placeholder support)' })
  @ApiParam({ name: 'id', description: 'The tournament UUID' })
  @ApiResponse({ status: 201, description: 'Team successfully registered' })
  @ApiResponse({ status: 400, description: 'Bad Request' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden' })
  @ApiResponse({ status: 409, description: 'Conflict - Duplicate registration' })
  async registerTeam(
    @Param('id') tournamentId: string,
    @CurrentUser() user: User,
    @Body() dto: RegisterTeamDto
  ) {
    return this.registrationsService.registerTeam(tournamentId, user.id, dto);
  }

  @Post('tournaments/:id/registrations/sync')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Sync or bulk register approved participants (Organizer only)' })
  @ApiParam({ name: 'id', description: 'The tournament UUID' })
  @ApiResponse({ status: 200, description: 'Registrations synced successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - User is not the organizer' })
  async syncRegistrations(
    @Param('id') tournamentId: string,
    @CurrentUser() user: User,
    @Body() body: { participants: any[] }
  ) {
    return this.registrationsService.syncRegistrations(tournamentId, user.id, body.participants || []);
  }

  @Get('tournaments/:id/registrations')
  @ApiOperation({ summary: 'Get all registrations for a tournament (Organizer only)' })
  @ApiParam({ name: 'id', description: 'The tournament UUID' })
  @ApiResponse({ status: 200, description: 'Registrations retrieved successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - User is not the organizer' })
  async getTournamentRegistrations(
    @Param('id') tournamentId: string,
    @CurrentUser() user: User
  ) {
    return this.registrationsService.getTournamentRegistrations(tournamentId, user.id);
  }

  @Get('registrations/me')
  @ApiOperation({ summary: 'Get current user registrations' })
  @ApiResponse({ status: 200, description: 'My registrations retrieved successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  async getMyRegistrations(@CurrentUser() user: User) {
    return this.registrationsService.getMyRegistrations(user.id);
  }

  @Patch('registrations/:id/approve')
  @ApiOperation({ summary: 'Approve a registration (Organizer only)' })
  @ApiParam({ name: 'id', description: 'The registration UUID' })
  @ApiResponse({ status: 200, description: 'Registration approved successfully' })
  @ApiResponse({ status: 400, description: 'Bad Request - Registration is withdrawn' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - User is not the organizer' })
  async approveRegistration(
    @Param('id') registrationId: string,
    @CurrentUser() user: User,
    @Body() dto: UpdateRegistrationStatusDto
  ) {
    return this.registrationsService.approveRegistration(registrationId, user.id, dto);
  }

  @Patch('registrations/:id/reject')
  @ApiOperation({ summary: 'Reject a registration (Organizer only)' })
  @ApiParam({ name: 'id', description: 'The registration UUID' })
  @ApiResponse({ status: 200, description: 'Registration rejected successfully' })
  @ApiResponse({ status: 400, description: 'Bad Request - Registration is withdrawn' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - User is not the organizer' })
  async rejectRegistration(
    @Param('id') registrationId: string,
    @CurrentUser() user: User,
    @Body() dto: UpdateRegistrationStatusDto
  ) {
    return this.registrationsService.rejectRegistration(registrationId, user.id, dto);
  }

  @Patch('registrations/:id/waitlist')
  @ApiOperation({ summary: 'Waitlist a registration (Organizer only)' })
  @ApiParam({ name: 'id', description: 'The registration UUID' })
  @ApiResponse({ status: 200, description: 'Registration waitlisted successfully' })
  @ApiResponse({ status: 400, description: 'Bad Request - Registration is withdrawn' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - User is not the organizer' })
  async waitlistRegistration(
    @Param('id') registrationId: string,
    @CurrentUser() user: User,
    @Body() dto: UpdateRegistrationStatusDto
  ) {
    return this.registrationsService.waitlistRegistration(registrationId, user.id, dto);
  }

  @Patch('registrations/:id/checkin')
  @ApiOperation({ summary: 'Check in a registration (Player self check-in, or Organizer force check-in)' })
  @ApiParam({ name: 'id', description: 'The registration UUID' })
  @ApiResponse({ status: 200, description: 'Registration checked in successfully' })
  @ApiResponse({ status: 400, description: 'Bad Request - Check-in not open or not approved' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Not the registered player or tournament organizer' })
  async checkInRegistration(
    @Param('id') registrationId: string,
    @CurrentUser() user: User
  ) {
    return this.registrationsService.checkInRegistration(registrationId, user.id);
  }

  @Patch('registrations/:id/withdraw')
  @ApiOperation({ summary: 'Withdraw a registration' })
  @ApiParam({ name: 'id', description: 'The registration UUID' })
  @ApiResponse({ status: 200, description: 'Registration withdrawn successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Not your registration' })
  async withdrawRegistration(
    @Param('id') registrationId: string,
    @CurrentUser() user: User
  ) {
    return this.registrationsService.withdrawRegistration(registrationId, user.id);
  }
}
