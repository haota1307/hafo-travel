import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

@Injectable()
export class AgentRepository {
  constructor(private readonly db: DataSource) {}

  async recordUsage(
    requestId: string,
    model: string,
    input: number,
    output: number,
  ) {
    await this.db.query(
      'INSERT INTO token_usage(request_id,model,input_tokens,output_tokens) VALUES ($1,$2,$3,$4)',
      [requestId, model, input, output],
    );
  }
}
