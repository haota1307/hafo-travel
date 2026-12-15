import { Module } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';

import {
  PostgresSagaOrchestrationRepository,
  SagaOrchestrationModule,
  SagaOrchestrationService,
} from '@common/saga-orchestration';

@Module({
  providers: [
    {
      provide: 'consumer',
      inject: [SagaOrchestrationService],
      useFactory: (saga: SagaOrchestrationService) => ({ saga }),
    },
  ],
})
class ConsumerModule {}

it('shares the root orchestrator with feature modules', async () => {
  const repository = new PostgresSagaOrchestrationRepository(
    new DataSource({ type: 'postgres' }),
  );
  const app = await Test.createTestingModule({
    imports: [
      SagaOrchestrationModule.forRoot({ repository, definitions: [] }),
      ConsumerModule,
    ],
  }).compile();

  try {
    expect(app.get('consumer').saga).toBe(app.get(SagaOrchestrationService));
  } finally {
    await app.close();
  }
});
