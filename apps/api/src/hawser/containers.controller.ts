import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  BadGatewayException,
  NotFoundException,
  Param,
  Post,
  Req,
  ServiceUnavailableException,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AgentsService } from '../agents/agents.service';
import { HawserService } from './hawser.service';
import { ContainerActionDto } from './dto/container-action.dto';

@UseGuards(JwtAuthGuard)
@Controller('agents/:agentId/containers')
export class ContainersController {
  constructor(
    private readonly agentsService: AgentsService,
    private readonly hawserService: HawserService,
  ) {}

  /**
   * POST /api/agents/:agentId/containers/:containerId/action
   * Dispatch a lifecycle action (start | stop | restart | remove) to a connected agent.
   */
  @Post(':containerId/action')
  @HttpCode(HttpStatus.OK)
  async performAction(
    @Param('agentId') agentId: string,
    @Param('containerId') containerId: string,
    @Body() dto: ContainerActionDto,
    @Req() req: any,
  ) {
    const agent = await this.agentsService.findOne(agentId);
    const containerExists = agent.containers.some(
      (c: { containerId: string }) => c.containerId === containerId,
    );
    if (!containerExists) {
      throw new NotFoundException(
        `Container ${containerId} not found on agent ${agent.name}`,
      );
    }

    const actorUsername = req.user?.username;

    try {
      const result = await this.hawserService.sendContainerAction(
        agentId,
        containerId,
        dto.action,
      );

      await this.agentsService.recordContainerActionAudit({
        agentId,
        containerId,
        action: dto.action,
        success: result.success,
        actorUsername,
        error: result.error,
      });

      if (!result.success) {
        throw new BadGatewayException(
          result.error || `Container ${dto.action} failed on agent`,
        );
      }

      return {
        success: true,
        agentId,
        containerId,
        action: dto.action,
      };
    } catch (err: any) {
      if (err instanceof BadGatewayException) {
        throw err;
      }

      await this.agentsService.recordContainerActionAudit({
        agentId,
        containerId,
        action: dto.action,
        success: false,
        actorUsername,
        error: err?.message || 'Agent unavailable',
      });

      throw new ServiceUnavailableException(
        err?.message || 'Agent is not connected',
      );
    }
  }
}
