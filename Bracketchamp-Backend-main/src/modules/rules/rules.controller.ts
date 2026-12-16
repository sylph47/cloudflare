import {
  Controller,
  Get,
  Post,
  Put,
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
import { RulesService } from './rules.service';
import { CreateRuleSetDto } from './dto/create-rule-set.dto';
import { UpdateRuleSetDto } from './dto/update-rule-set.dto';

@ApiTags('Tournament Rules')
@Controller('tournaments/:id/rules')
export class RulesController {
  constructor(private readonly rulesService: RulesService) {}

  @Post()
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a rule set for a tournament' })
  @ApiParam({ name: 'id', description: 'The tournament UUID' })
  @ApiResponse({ status: 201, description: 'Rule set successfully created' })
  @ApiResponse({ status: 400, description: 'Bad Request' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Only the organizer can perform this' })
  @ApiResponse({ status: 404, description: 'Tournament not found' })
  @ApiResponse({ status: 409, description: 'Conflict - Rule set already exists' })
  async create(
    @Param('id') tournamentId: string,
    @CurrentUser() user: User,
    @Body() dto: CreateRuleSetDto,
  ) {
    return this.rulesService.create(tournamentId, user.id, dto);
  }

  @Get()
  @ApiOperation({ summary: 'Retrieve the rule set for a tournament' })
  @ApiParam({ name: 'id', description: 'The tournament UUID' })
  @ApiResponse({ status: 200, description: 'Rule set details retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Tournament or rule set not found' })
  async findOne(@Param('id') tournamentId: string) {
    return this.rulesService.findOne(tournamentId);
  }

  @Put()
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update an existing tournament rule set' })
  @ApiParam({ name: 'id', description: 'The tournament UUID' })
  @ApiResponse({ status: 200, description: 'Rule set updated successfully' })
  @ApiResponse({ status: 400, description: 'Bad Request' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Only the organizer can perform this' })
  @ApiResponse({ status: 404, description: 'Tournament or rule set not found' })
  async update(
    @Param('id') tournamentId: string,
    @CurrentUser() user: User,
    @Body() dto: UpdateRuleSetDto,
  ) {
    return this.rulesService.update(tournamentId, user.id, dto);
  }

  @Delete()
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete a tournament rule set' })
  @ApiParam({ name: 'id', description: 'The tournament UUID' })
  @ApiResponse({ status: 200, description: 'Rule set deleted successfully' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Only the organizer can perform this' })
  @ApiResponse({ status: 404, description: 'Tournament or rule set not found' })
  async delete(@Param('id') tournamentId: string, @CurrentUser() user: User) {
    return this.rulesService.delete(tournamentId, user.id);
  }

  @Get('stages/:stageId')
  @ApiOperation({ summary: 'Retrieve the rule set for a specific tournament stage' })
  @ApiParam({ name: 'id', description: 'The tournament UUID' })
  @ApiParam({ name: 'stageId', description: 'The stage UUID' })
  @ApiResponse({ status: 200, description: 'Stage rule set details retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Tournament or stage not found' })
  async getStageRules(
    @Param('id') tournamentId: string,
    @Param('stageId') stageId: string,
  ) {
    return this.rulesService.getStageRules(tournamentId, stageId);
  }

  @Put('stages/:stageId')
  @UseGuards(AuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Configure or update the rule set for a specific tournament stage' })
  @ApiParam({ name: 'id', description: 'The tournament UUID' })
  @ApiParam({ name: 'stageId', description: 'The stage UUID' })
  @ApiResponse({ status: 200, description: 'Stage rule set configured successfully' })
  @ApiResponse({ status: 400, description: 'Bad Request' })
  @ApiResponse({ status: 401, description: 'Unauthorized' })
  @ApiResponse({ status: 403, description: 'Forbidden - Only the organizer can perform this' })
  @ApiResponse({ status: 404, description: 'Tournament or stage not found' })
  @ApiResponse({ status: 409, description: 'Conflict - Stage already has generated matches or has started' })
  async upsertStageRules(
    @Param('id') tournamentId: string,
    @Param('stageId') stageId: string,
    @CurrentUser() user: User,
    @Body() dto: UpdateRuleSetDto,
  ) {
    return this.rulesService.upsertStageRules(tournamentId, stageId, user.id, dto);
  }
}
