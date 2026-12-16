import { Controller, Get, Param, Query } from '@nestjs/common';
import { ApiOperation, ApiParam, ApiQuery, ApiResponse, ApiTags } from '@nestjs/swagger';
import { GamesService } from './games.service';

@ApiTags('Games')
@Controller('games')
export class GamesController {
  constructor(private readonly gamesService: GamesService) {}

  @Get()
  @ApiOperation({ summary: 'Retrieve the authoritative game catalog from PostgreSQL' })
  @ApiQuery({
    name: 'category',
    required: false,
    description: 'Filter by category (Esports, Board Games, Card Games, Sports)',
  })
  @ApiQuery({
    name: 'includeInactive',
    required: false,
    type: Boolean,
    description: 'Include inactive games if set to true',
  })
  @ApiResponse({ status: 200, description: 'Game catalog retrieved successfully' })
  async findAll(
    @Query('category') category?: string,
    @Query('includeInactive') includeInactive?: string,
  ) {
    return this.gamesService.findAll({
      category,
      activeOnly: includeInactive !== 'true',
    });
  }

  @Get(':idOrAlias')
  @ApiOperation({ summary: 'Retrieve a single game from the catalog by ID, name, or alias' })
  @ApiParam({ name: 'idOrAlias', description: 'Game ID, exact name, or known alias' })
  @ApiResponse({ status: 200, description: 'Game retrieved successfully' })
  @ApiResponse({ status: 404, description: 'Game not found' })
  async findOne(@Param('idOrAlias') idOrAlias: string) {
    return this.gamesService.findOne(idOrAlias);
  }
}
