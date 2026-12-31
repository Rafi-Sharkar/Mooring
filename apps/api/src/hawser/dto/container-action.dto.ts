import { IsIn } from 'class-validator';
import type { ContainerActionType } from '../interfaces/ws-messages';

export class ContainerActionDto {
  @IsIn(['start', 'stop', 'restart', 'remove'])
  action!: ContainerActionType;
}
