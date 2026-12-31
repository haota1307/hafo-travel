import { IsInt, Max, Min } from 'class-validator';

export class AppConfiguration {
  @IsInt()
  @Min(1)
  @Max(65535)
  PORT = Number(process.env['PORT'] || 3300);
}
