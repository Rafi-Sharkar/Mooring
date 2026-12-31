import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  ServiceUnavailableException,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AgentsService } from '../agents/agents.service';
import { HawserService } from './hawser.service';
import { CheckPortDto } from './dto/check-port.dto';

@UseGuards(JwtAuthGuard)
@Controller('agents/:agentId/ports')
export class PortsController {
  constructor(
    private readonly agentsService: AgentsService,
    private readonly hawserService: HawserService,
  ) {}

  /**
   * POST /api/agents/:agentId/ports/check
   * Check whether a TCP port is available on the target agent's server.
   */
  @Post('check')
  @HttpCode(HttpStatus.OK)
  async checkPort(
    @Param('agentId') agentId: string,
    @Body() dto: CheckPortDto,
  ) {
    await this.agentsService.findOne(agentId);

    try {
      const result = await this.hawserService.checkPortAvailability(
        agentId,
        dto.port,
      );
      return {
        port: result.port,
        available: result.available,
        ...(result.reason ? { reason: result.reason } : {}),
        ...(result.containerName ? { containerName: result.containerName } : {}),
      };
    } catch (err: any) {
      throw new ServiceUnavailableException(
        err?.message || 'Agent is not connected',
      );
    }
  }
}
