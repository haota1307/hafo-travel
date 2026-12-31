import { Module } from '@nestjs/common';

import { ConversationModule } from '@ai-agent/conversation/conversation.module';
import { ToolsModule } from '@ai-agent/tools/tools.module';
import { AgentController } from '@ai-agent/agent/controllers/agent.controller';
import { AgentService } from '@ai-agent/agent/services/agent.service';

@Module({
  imports: [ConversationModule, ToolsModule],
  controllers: [AgentController],
  providers: [AgentService],
})
export class AgentModule {}
