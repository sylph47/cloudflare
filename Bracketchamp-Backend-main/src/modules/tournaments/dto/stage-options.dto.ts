import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, plainToInstance } from 'class-transformer';
import {
  Allow,
  ArrayUnique,
  IsArray,
  IsIn,
  IsString,
  ValidateIf,
  ValidationArguments,
  ValidatorConstraint,
  ValidatorConstraintInterface,
  validateSync,
} from 'class-validator';

export const ROUND_ROBIN_TIEBREAKER_VALUES = [
  'HEAD_TO_HEAD',
  'SCORE_DIFFERENCE',
  'POINTS_FOR',
  'WINS',
  'WIN_PERCENTAGE',
  'SONNEBORN_BERGER',
  'BUCHHOLZ',
] as const;

export type RoundRobinTiebreakerKey =
  (typeof ROUND_ROBIN_TIEBREAKER_VALUES)[number];

export class StageOptionsDto {
  @ApiPropertyOptional({
    description:
      'Ordered Round Robin tiebreaker criteria. Explicit empty array [] means points-only ranking.',
    enum: ROUND_ROBIN_TIEBREAKER_VALUES,
    isArray: true,
  })
  @Transform(({ obj, key }) => (obj && key in obj ? obj[key] : undefined), {
    toClassOnly: true,
  })
  @ValidateIf((_, value) => value !== undefined)
  @IsArray({ message: 'stageOptions.tiebreakers must be an array' })
  @ArrayUnique({
    message: 'stageOptions.tiebreakers must not contain duplicate values',
  })
  @IsString({
    each: true,
    message: 'each value in stageOptions.tiebreakers must be a string',
  })
  @IsIn(ROUND_ROBIN_TIEBREAKER_VALUES, {
    each: true,
    message: `each value in stageOptions.tiebreakers must be one of the following values: ${ROUND_ROBIN_TIEBREAKER_VALUES.join(', ')}`,
  })
  tiebreakers?: RoundRobinTiebreakerKey[];

  @ApiPropertyOptional({ description: 'Legacy tiebreak method setting' })
  @Allow()
  tiebreakMethod?: any;

  @ApiPropertyOptional({ description: 'Qualification count setting' })
  @Allow()
  qualificationCount?: any;

  @ApiPropertyOptional({ description: 'Qualifiers per group setting' })
  @Allow()
  qualifiersPerGroup?: any;

  @ApiPropertyOptional({ description: 'Group count setting' })
  @Allow()
  groupCount?: any;

  @ApiPropertyOptional({ description: 'Legacy groups count alias' })
  @Allow()
  groupsCount?: any;

  @ApiPropertyOptional({ description: 'Legacy numGroups alias' })
  @Allow()
  numGroups?: any;

  @ApiPropertyOptional({ description: 'Number of Swiss rounds' })
  @Allow()
  swissRounds?: any;

  @ApiPropertyOptional({ description: 'Stage match format' })
  @Allow()
  matchFormat?: any;

  @ApiPropertyOptional({ description: 'Allow draws flag' })
  @Allow()
  allowDraws?: any;

  @ApiPropertyOptional({ description: 'Third place match flag' })
  @Allow()
  thirdPlaceMatch?: any;

  @ApiPropertyOptional({ description: 'Allow third place match flag' })
  @Allow()
  allowThirdPlaceMatch?: any;

  @ApiPropertyOptional({ description: 'Round Robin type setting' })
  @Allow()
  roundRobinType?: any;

  @ApiPropertyOptional({ description: 'Seeding method setting' })
  @Allow()
  seedingMethod?: any;

  [key: string]: any;
}

@ValidatorConstraint({ name: 'StageOptionsValidator', async: false })
export class StageOptionsValidator implements ValidatorConstraintInterface {
  private collectErrors(value: unknown, propertyName: string): string[] {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return [];
    }
    const instance = plainToInstance(StageOptionsDto, value, {
      enableImplicitConversion: false,
    });
    const errors = validateSync(instance, {
      whitelist: false,
      forbidNonWhitelisted: false,
    });
    const messages: string[] = [];
    for (const err of errors) {
      if (err.constraints) {
        for (const msg of Object.values(err.constraints)) {
          messages.push(msg.replace(/stageOptions\./g, `${propertyName}.`));
        }
      }
    }
    return messages;
  }

  validate(value: unknown, args: ValidationArguments): boolean {
    if (value === undefined || value === null) return true;
    if (typeof value !== 'object' || Array.isArray(value)) return true;
    return this.collectErrors(value, args.property).length === 0;
  }

  defaultMessage(args: ValidationArguments): string {
    const messages = this.collectErrors(args.value, args.property);
    return messages.length > 0
      ? messages.join('; ')
      : `${args.property} contains invalid stage options`;
  }
}
