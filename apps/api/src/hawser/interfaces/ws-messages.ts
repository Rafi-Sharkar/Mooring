/**
 * WebSocket message type definitions for Dockhand ↔ Hawser communication.
 */

// === Messages FROM agent TO server ===

export interface AuthMessage {
  type: 'auth';
  token: string;
  agentName: string;
}

export interface HeartbeatMessage {
  type: 'heartbeat';
  timestamp: number;
}

export interface ContainerInfo {
  containerId: string;
  name: string;
  image: string;
  status: string;
  state: string;
}

export interface ContainerSyncMessage {
  type: 'containers:sync';
  containers: ContainerInfo[];
}

export interface ContainerStats {
  containerId: string;
  cpuPercent: number;
  memUsage: number;
  memLimit: number;
  netRx: number;
  netTx: number;
}

export interface ContainerStatsMessage {
  type: 'containers:stats';
  stats: ContainerStats[];
}

export interface SystemInfoMessage {
  type: 'system:info';
  hostname: string;
  platform: string;
  arch: string;
  dockerVersion: string;
  totalMemory: number;
  cpuCount: number;
}

export type ContainerActionType = 'start' | 'stop' | 'restart' | 'remove';

export interface ContainerActionResultMessage {
  type: 'container:action:result';
  requestId?: string;
  containerId: string;
  action: ContainerActionType;
  success: boolean;
  error?: string;
}

export interface PortCheckResultMessage {
  type: 'port:check:result';
  requestId?: string;
  port: number;
  available: boolean;
  reason?: string;
  containerName?: string;
}

export type AgentMessage =
  | AuthMessage
  | HeartbeatMessage
  | ContainerSyncMessage
  | ContainerStatsMessage
  | SystemInfoMessage
  | ContainerActionResultMessage
  | PortCheckResultMessage;

// === Messages FROM server TO agent ===

export interface AuthResponseMessage {
  type: 'auth:response';
  success: boolean;
  agentId?: string;
  error?: string;
}

export interface ContainerActionMessage {
  type: 'container:action';
  requestId: string;
  action: ContainerActionType;
  containerId: string;
}

export interface PortCheckMessage {
  type: 'port:check';
  requestId: string;
  port: number;
}

export type ServerMessage =
  | AuthResponseMessage
  | ContainerActionMessage
  | PortCheckMessage;
