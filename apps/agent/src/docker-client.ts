import Docker from 'dockerode';
import * as net from 'node:net';

const docker = new Docker({ socketPath: '/var/run/docker.sock' });

export interface ContainerInfo {
  containerId: string;
  name: string;
  image: string;
  status: string;
  state: string;
}

export interface ContainerStats {
  containerId: string;
  cpuPercent: number;
  memUsage: number;
  memLimit: number;
  netRx: number;
  netTx: number;
}

/**
 * List all containers (running + stopped).
 */
export async function listContainers(): Promise<ContainerInfo[]> {
  const containers = await docker.listContainers({ all: true });

  return containers.map((c) => ({
    containerId: c.Id.substring(0, 12),
    name: c.Names[0]?.replace(/^\//, '') || 'unknown',
    image: c.Image,
    status: c.Status,
    state: c.State,
  }));
}

/**
 * Get resource stats for all running containers.
 */
export async function getContainerStats(): Promise<ContainerStats[]> {
  const containers = await docker.listContainers({ filters: { status: ['running'] } });
  const statsPromises = containers.map(async (c) => {
    try {
      const container = docker.getContainer(c.Id);
      const stats = await container.stats({ stream: false }) as any;

      // Calculate CPU percentage
      const cpuDelta =
        stats.cpu_stats.cpu_usage.total_usage -
        stats.precpu_stats.cpu_usage.total_usage;
      const systemDelta =
        stats.cpu_stats.system_cpu_usage -
        stats.precpu_stats.system_cpu_usage;
      const cpuCount = stats.cpu_stats.online_cpus || 1;
      const cpuPercent =
        systemDelta > 0 ? (cpuDelta / systemDelta) * cpuCount * 100 : 0;

      // Memory
      const memUsage = stats.memory_stats.usage || 0;
      const memLimit = stats.memory_stats.limit || 0;

      // Network I/O
      let netRx = 0;
      let netTx = 0;
      if (stats.networks) {
        for (const iface of Object.values(stats.networks) as any[]) {
          netRx += iface.rx_bytes || 0;
          netTx += iface.tx_bytes || 0;
        }
      }

      return {
        containerId: c.Id.substring(0, 12),
        cpuPercent: Math.round(cpuPercent * 100) / 100,
        memUsage,
        memLimit,
        netRx,
        netTx,
      };
    } catch (err) {
      console.error(`Failed to get stats for container ${c.Id.substring(0, 12)}:`, err);
      return null;
    }
  });

  const results = await Promise.all(statsPromises);
  return results.filter((s): s is ContainerStats => s !== null);
}

/**
 * Get Docker version info.
 */
export async function getDockerVersion(): Promise<string> {
  try {
    const info = await docker.version();
    return info.Version || 'unknown';
  } catch {
    return 'unknown';
  }
}

export type ContainerAction = 'start' | 'stop' | 'restart' | 'remove';

const ALLOWED_ACTIONS = new Set<ContainerAction>([
  'start',
  'stop',
  'restart',
  'remove',
]);

/**
 * Execute an allowlisted lifecycle action on a Docker container.
 */
export async function performContainerAction(
  containerId: string,
  action: ContainerAction,
): Promise<void> {
  if (!ALLOWED_ACTIONS.has(action)) {
    throw new Error(`Unsupported container action: ${action}`);
  }
  if (!containerId || !/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(containerId)) {
    throw new Error('Invalid container ID');
  }

  const container = docker.getContainer(containerId);

  switch (action) {
    case 'start':
      await container.start();
      break;
    case 'stop':
      await container.stop();
      break;
    case 'restart':
      await container.restart();
      break;
    case 'remove':
      await container.remove({ force: true });
      break;
  }
}

export interface PortCheckResult {
  port: number;
  available: boolean;
  reason?: string;
  containerName?: string;
}

/**
 * Check if a TCP port is available by inspecting running Docker container
 * port bindings and attempting an ephemeral TCP bind on 0.0.0.0.
 */
export async function checkPortAvailability(port: number): Promise<PortCheckResult> {
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    return { port, available: false, reason: 'Port must be an integer between 1 and 65535' };
  }

  // 1. Check running Docker containers' published host ports (works even in bridge mode)
  const running = await docker.listContainers({ filters: { status: ['running'] } });
  for (const c of running) {
    const match = c.Ports?.find((p) => p.PublicPort === port);
    if (match) {
      const containerName = c.Names[0]?.replace(/^\//, '') || c.Id.substring(0, 12);
      return {
        port,
        available: false,
        containerName,
        reason: `Port ${port} is bound by container "${containerName}"`,
      };
    }
  }

  // 2. Attempt an ephemeral TCP bind to catch host/namespace listeners
  return new Promise((resolve) => {
    const server = net.createServer();
    server.unref();

    server.once('error', (err: NodeJS.ErrnoException) => {
      if (err.code === 'EADDRINUSE') {
        resolve({ port, available: false, reason: `Port ${port} is already in use` });
      } else if (err.code === 'EACCES') {
        resolve({ port, available: false, reason: `Permission denied checking port ${port}` });
      } else {
        resolve({ port, available: false, reason: err.message });
      }
    });

    server.once('listening', () => {
      server.close(() => {
        resolve({ port, available: true });
      });
    });

    server.listen(port, '0.0.0.0');
  });
}
