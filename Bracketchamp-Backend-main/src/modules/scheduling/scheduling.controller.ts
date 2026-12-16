import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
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
import { SchedulingService } from './scheduling.service';
import { CreateVenueDto } from './dto/create-venue.dto';
import { UpdateVenueDto } from './dto/update-venue.dto';
import { CreateScheduleDto } from './dto/create-schedule.dto';
import { UpdateScheduleDto } from './dto/update-schedule.dto';

@ApiTags('Scheduling')
@Controller()
export class SchedulingController {
  constructor(private readonly schedulingService: SchedulingService) {}

  @Post('tournaments/:tournamentId/venues')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a new venue for a tournament' })
  @ApiParam({ name: 'tournamentId', description: 'The tournament UUID' })
  @ApiResponse({ status: 201, description: 'Venue created successfully' })
  @ApiResponse({ status: 400, description: 'Bad Request - Validation or constraint failed' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Only the tournament organizer or admin can create venues' })
  @ApiResponse({ status: 404, description: 'Tournament not found' })
  async createVenue(
    @Param('tournamentId') tournamentId: string,
    @CurrentUser() user: User,
    @Body() dto: CreateVenueDto,
  ) {
    return this.schedulingService.createVenue(tournamentId, user, dto);
  }

  @Get('tournaments/:tournamentId/venues')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'List all venues for a tournament' })
  @ApiParam({ name: 'tournamentId', description: 'The tournament UUID' })
  @ApiResponse({ status: 200, description: 'List of venues retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Tournament not found' })
  async getVenuesByTournament(@Param('tournamentId') tournamentId: string) {
    return this.schedulingService.getVenuesByTournament(tournamentId);
  }

  @Get('venues/:id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Retrieve details of a single venue' })
  @ApiParam({ name: 'id', description: 'The venue UUID' })
  @ApiResponse({ status: 200, description: 'Venue details retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Venue not found' })
  async getVenueById(@Param('id') id: string) {
    return this.schedulingService.getVenueById(id);
  }

  @Put('venues/:id')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update a venue' })
  @ApiParam({ name: 'id', description: 'The venue UUID' })
  @ApiResponse({ status: 200, description: 'Venue updated successfully' })
  @ApiResponse({ status: 400, description: 'Bad Request' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Only the organizer or admin can modify' })
  @ApiResponse({ status: 404, description: 'Venue not found' })
  async updateVenue(
    @Param('id') id: string,
    @CurrentUser() user: User,
    @Body() dto: UpdateVenueDto,
  ) {
    return this.schedulingService.updateVenue(id, user, dto);
  }

  @Patch('venues/:id')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update a venue (PATCH version)' })
  @ApiParam({ name: 'id', description: 'The venue UUID' })
  @ApiResponse({ status: 200, description: 'Venue updated successfully' })
  @ApiResponse({ status: 400, description: 'Bad Request' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Only the organizer or admin can modify' })
  @ApiResponse({ status: 404, description: 'Venue not found' })
  async updateVenuePatch(
    @Param('id') id: string,
    @CurrentUser() user: User,
    @Body() dto: UpdateVenueDto,
  ) {
    return this.schedulingService.updateVenue(id, user, dto);
  }

  @Delete('venues/:id')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete a venue' })
  @ApiParam({ name: 'id', description: 'The venue UUID' })
  @ApiResponse({ status: 200, description: 'Venue deleted successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Only the organizer or admin can delete' })
  @ApiResponse({ status: 404, description: 'Venue not found' })
  async deleteVenue(
    @Param('id') id: string,
    @CurrentUser() user: User,
  ) {
    return this.schedulingService.deleteVenue(id, user);
  }

  @Post('matches/:matchId/schedules')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create or assign a schedule to a match' })
  @ApiParam({ name: 'matchId', description: 'The match UUID' })
  @ApiResponse({ status: 201, description: 'Schedule created successfully' })
  @ApiResponse({ status: 400, description: 'Bad Request - Validation or state constraint failed' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Only the organizer or admin can schedule matches' })
  @ApiResponse({ status: 404, description: 'Match, venue, or tournament not found' })
  async createSchedule(
    @Param('matchId') matchId: string,
    @CurrentUser() user: User,
    @Body() dto: CreateScheduleDto,
  ) {
    return this.schedulingService.createSchedule(matchId, user, dto);
  }

  @Get('schedules/:id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Retrieve details of a single match schedule' })
  @ApiParam({ name: 'id', description: 'The schedule UUID' })
  @ApiResponse({ status: 200, description: 'Schedule details retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Schedule not found' })
  async getScheduleById(@Param('id') id: string) {
    return this.schedulingService.getScheduleById(id);
  }

  @Put('schedules/:id')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update or reschedule a match schedule' })
  @ApiParam({ name: 'id', description: 'The schedule UUID' })
  @ApiResponse({ status: 200, description: 'Schedule updated successfully' })
  @ApiResponse({ status: 400, description: 'Bad Request' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Only the organizer or admin can modify' })
  @ApiResponse({ status: 404, description: 'Schedule not found' })
  async updateSchedule(
    @Param('id') id: string,
    @CurrentUser() user: User,
    @Body() dto: UpdateScheduleDto,
  ) {
    return this.schedulingService.updateSchedule(id, user, dto);
  }

  @Patch('schedules/:id')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update or reschedule a match schedule (PATCH version)' })
  @ApiParam({ name: 'id', description: 'The schedule UUID' })
  @ApiResponse({ status: 200, description: 'Schedule updated successfully' })
  @ApiResponse({ status: 400, description: 'Bad Request' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Only the organizer or admin can modify' })
  @ApiResponse({ status: 404, description: 'Schedule not found' })
  async updateSchedulePatch(
    @Param('id') id: string,
    @CurrentUser() user: User,
    @Body() dto: UpdateScheduleDto,
  ) {
    return this.schedulingService.updateSchedule(id, user, dto);
  }

  @Delete('schedules/:id')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Cancel or delete a schedule' })
  @ApiParam({ name: 'id', description: 'The schedule UUID' })
  @ApiResponse({ status: 200, description: 'Schedule deleted/cancelled successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Only the organizer or admin can delete' })
  @ApiResponse({ status: 404, description: 'Schedule not found' })
  async deleteSchedule(
    @Param('id') id: string,
    @CurrentUser() user: User,
  ) {
    return this.schedulingService.deleteSchedule(id, user);
  }
}
