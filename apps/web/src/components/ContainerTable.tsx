'use client';

import React, { useState } from 'react';
import {
  performContainerAction,
  type Container,
  type ContainerAction,
} from '@/lib/api';

function formatBytes(bytes: number | null): string {
  if (bytes === null || bytes === undefined) return '-';
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`;
}

function formatCpu(cpu: number | null): string {
  if (cpu === null || cpu === undefined) return '-';
  return `${cpu.toFixed(1)}%`;
}

interface ContainerTableProps {
  agentId: string;
  agentStatus: 'ONLINE' | 'OFFLINE' | 'STALE';
  containers: Container[];
  onActionComplete?: () => void | Promise<void>;
}

export default function ContainerTable({
  agentId,
  agentStatus,
  containers,
  onActionComplete,
}: ContainerTableProps) {
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const isAgentOnline = agentStatus === 'ONLINE';

  const handleAction = async (
    container: Container,
    action: ContainerAction,
  ) => {
    if (action === 'remove') {
      const ok = confirm(
        `Remove container "${container.name}" (${container.containerId})? This will force-remove it.`,
      );
      if (!ok) return;
    }

    const key = `${container.containerId}:${action}`;
    setPendingKey(key);
    setActionError(null);

    try {
      await performContainerAction(agentId, container.containerId, action);
      if (onActionComplete) {
        await onActionComplete();
      }
    } catch (err: any) {
      setActionError(
        err?.message || `Failed to ${action} container "${container.name}"`,
      );
    } finally {
      setPendingKey(null);
    }
  };

  if (containers.length === 0) {
    return (
      <div className="empty-state" style={{ padding: '40px' }}>
        <div className="empty-state-icon">📦</div>
        <div className="empty-state-title">No Containers</div>
        <div className="empty-state-text">
          This agent hasn&apos;t reported any containers yet.
        </div>
      </div>
    );
  }

  return (
    <div className="container-table-wrapper">
      {actionError && (
        <div
          style={{
            marginBottom: '12px',
            padding: '10px 14px',
            borderRadius: 'var(--radius-sm)',
            background: 'rgba(239, 68, 68, 0.12)',
            border: '1px solid rgba(239, 68, 68, 0.35)',
            color: '#fca5a5',
            fontSize: '13px',
          }}
        >
          {actionError}
        </div>
      )}
      <table className="container-table">
        <thead>
          <tr>
            <th>Name</th>
            <th>Image</th>
            <th>State</th>
            <th>Status</th>
            <th>CPU</th>
            <th>Memory</th>
            <th>Net I/O</th>
            <th style={{ textAlign: 'right' }}>Actions</th>
          </tr>
        </thead>
        <tbody>
          {containers.map((container) => {
            const isRunning = container.state === 'running';
            const isBusy = pendingKey?.startsWith(`${container.containerId}:`);

            return (
              <tr key={container.id}>
                <td>
                  <span className="container-name">{container.name}</span>
                </td>
                <td>
                  <span className="container-image">{container.image}</span>
                </td>
                <td>
                  <span className={`container-state ${container.state}`}>
                    {container.state}
                  </span>
                </td>
                <td style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                  {container.status}
                </td>
                <td>
                  <span className="stat-mini cpu">
                    {formatCpu(container.cpuPercent)}
                  </span>
                </td>
                <td>
                  <span className="stat-mini mem">
                    {formatBytes(container.memUsage)}
                    {container.memLimit ? ` / ${formatBytes(container.memLimit)}` : ''}
                  </span>
                </td>
                <td>
                  <span className="stat-mini" style={{ color: 'var(--text-secondary)' }}>
                    ↓{formatBytes(container.netRx)} ↑{formatBytes(container.netTx)}
                  </span>
                </td>
                <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                  <div style={{ display: 'inline-flex', gap: '6px' }}>
                    {!isRunning ? (
                      <button
                        className="btn btn-sm"
                        style={{
                          padding: '4px 10px',
                          fontSize: '12px',
                          background: 'rgba(16, 185, 129, 0.15)',
                          color: '#34d399',
                          border: '1px solid rgba(16, 185, 129, 0.35)',
                        }}
                        disabled={!isAgentOnline || isBusy}
                        onClick={() => handleAction(container, 'start')}
                        title={isAgentOnline ? 'Start container' : 'Agent is offline'}
                      >
                        {pendingKey === `${container.containerId}:start` ? '...' : 'Start'}
                      </button>
                    ) : (
                      <>
                        <button
                          className="btn btn-sm"
                          style={{
                            padding: '4px 10px',
                            fontSize: '12px',
                            background: 'rgba(59, 130, 246, 0.15)',
                            color: '#60a5fa',
                            border: '1px solid rgba(59, 130, 246, 0.35)',
                          }}
                          disabled={!isAgentOnline || isBusy}
                          onClick={() => handleAction(container, 'restart')}
                          title={isAgentOnline ? 'Restart container' : 'Agent is offline'}
                        >
                          {pendingKey === `${container.containerId}:restart` ? '...' : 'Restart'}
                        </button>
                        <button
                          className="btn btn-sm"
                          style={{
                            padding: '4px 10px',
                            fontSize: '12px',
                            background: 'rgba(245, 158, 11, 0.15)',
                            color: '#fbbf24',
                            border: '1px solid rgba(245, 158, 11, 0.35)',
                          }}
                          disabled={!isAgentOnline || isBusy}
                          onClick={() => handleAction(container, 'stop')}
                          title={isAgentOnline ? 'Stop container' : 'Agent is offline'}
                        >
                          {pendingKey === `${container.containerId}:stop` ? '...' : 'Stop'}
                        </button>
                      </>
                    )}
                    <button
                      className="btn btn-danger btn-sm"
                      style={{ padding: '4px 10px', fontSize: '12px' }}
                      disabled={!isAgentOnline || isBusy}
                      onClick={() => handleAction(container, 'remove')}
                      title={isAgentOnline ? 'Force remove container' : 'Agent is offline'}
                    >
                      {pendingKey === `${container.containerId}:remove` ? '...' : 'Remove'}
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
