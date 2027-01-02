import { IsInt, IsString, Max, Min } from 'class-validator';

export class AgentConfiguration {
  @IsString()
  readonly API_KEY = process.env['OPENAI_API_KEY'] || '';

  @IsString()
  readonly MODEL = process.env['AI_AGENT_MODEL'] || 'gpt-4.1-mini';

  @IsString()
  readonly EMBEDDING_MODEL =
    process.env['AI_AGENT_EMBEDDING_MODEL'] || 'text-embedding-3-small';

  @IsInt()
  @Min(1)
  @Max(Number.MAX_SAFE_INTEGER)
  readonly MAX_TOKENS = Number(process.env['AI_AGENT_MAX_TOKENS'] || 16_000);

  @IsInt()
  @Min(16)
  @Max(Number.MAX_SAFE_INTEGER)
  readonly MAX_OUTPUT_TOKENS = Number(
    process.env['AI_AGENT_MAX_OUTPUT_TOKENS'] || 600,
  );

  @IsInt()
  @Min(0)
  @Max(10)
  readonly MAX_TOOL_CALLS = Number(process.env['AI_AGENT_MAX_TOOL_CALLS'] || 5);

  @IsInt()
  @Min(1)
  @Max(45000)
  readonly TURN_TIMEOUT_MS = Number(
    process.env['AI_AGENT_TURN_TIMEOUT_MS'] || 30000,
  );

  @IsInt()
  @Min(1)
  @Max(45000)
  readonly OPENAI_TIMEOUT_MS = Number(
    process.env['AI_AGENT_OPENAI_TIMEOUT_MS'] || 15000,
  );

  @IsInt()
  @Min(0)
  @Max(86_400)
  readonly SYNC_SECONDS = Number(
    process.env['AI_AGENT_SYNC_SECONDS'] || 86_400,
  );
}
