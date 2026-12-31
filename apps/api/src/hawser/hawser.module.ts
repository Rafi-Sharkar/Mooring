import { Module } from '@nestjs/common';
import { HawserGateway } from './hawser.gateway';
import { HawserService } from './hawser.service';
import { ContainersController } from './containers.controller';
import { PortsController } from './ports.controller';
import { AgentsModule } from '../agents/agents.module';

@Module({
  imports: [AgentsModule],
  controllers: [ContainersController, PortsController],
  providers: [HawserGateway, HawserService],
  exports: [HawserService],
})
export class HawserModule {}
