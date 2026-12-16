import { ApiPropertyOptional } from '@nestjs/swagger';

export class GenerateBracketDto {
  // Currently, the engine generates based strictly on the configured Rule Set of the tournament.
  // We keep this DTO for future extension (such as manual overrides or seeding configs).
}
