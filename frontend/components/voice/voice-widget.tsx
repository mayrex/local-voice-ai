'use client';

import { useRouter } from 'next/navigation';
import { useMaybeRoomContext, useVoiceAssistant } from '@livekit/components-react';
import { Microphone } from '@phosphor-icons/react';

type AgentState =
  | 'disconnected'
  | 'connecting'
  | 'initializing'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'idle';

const DOT_COLOR: Partial<Record<AgentState, string>> = {
  listening: '#7c6af7',
  thinking: '#f59e0b',
  speaking: '#06b6d4',
};

function ConnectedState() {
  const { state } = useVoiceAssistant();
  const agentState = state as AgentState;
  const dotColor = DOT_COLOR[agentState] ?? '#7c6af7';

  return (
    <div
      style={{
        width: 200,
        height: 72,
        borderRadius: 12,
        background: 'rgba(10,10,18,0.85)',
        border: '1px solid rgba(124,106,247,0.35)',
        backdropFilter: 'blur(12px)',
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        padding: '0 16px',
      }}
    >
      <span
        style={{
          width: 8,
          height: 8,
          borderRadius: '50%',
          background: dotColor,
          boxShadow: `0 0 6px ${dotColor}`,
          flexShrink: 0,
          animation: 'pulse 1.5s ease-in-out infinite',
        }}
      />
      <span
        style={{
          fontSize: 12,
          color: 'var(--color-foreground)',
          fontWeight: 500,
          flexShrink: 0,
        }}
      >
        Jarvis · Attivo
      </span>
      <div style={{ display: 'flex', alignItems: 'center', gap: 2, marginLeft: 'auto' }}>
        {[0.6, 1.0, 0.7, 0.9, 0.5, 0.8].map((h, i) => (
          <span
            key={i}
            style={{
              display: 'inline-block',
              width: 3,
              height: agentState === 'speaking' ? 20 * h : 6,
              borderRadius: 2,
              background: '#7c6af7',
              transition: 'height 0.15s ease',
            }}
          />
        ))}
      </div>
    </div>
  );
}

function DormantButton() {
  const router = useRouter();
  return (
    <button
      aria-label="Avvia sessione vocale"
      onClick={() => router.push('/voice')}
      style={{
        width: 40,
        height: 40,
        borderRadius: '50%',
        border: '1px solid rgba(124,106,247,0.5)',
        background: 'var(--brain-surface)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        cursor: 'pointer',
        color: '#7c6af7',
        transition: 'border-color 0.15s, box-shadow 0.15s',
      }}
      onMouseEnter={(e) => {
        (e.currentTarget as HTMLButtonElement).style.boxShadow = '0 0 10px rgba(124,106,247,0.4)';
        (e.currentTarget as HTMLButtonElement).style.borderColor = 'rgba(124,106,247,0.9)';
      }}
      onMouseLeave={(e) => {
        (e.currentTarget as HTMLButtonElement).style.boxShadow = '';
        (e.currentTarget as HTMLButtonElement).style.borderColor = 'rgba(124,106,247,0.5)';
      }}
    >
      <Microphone size={18} />
    </button>
  );
}

export function VoiceWidget() {
  const room = useMaybeRoomContext();

  return (
    <div style={{ position: 'fixed', bottom: 20, right: 20, zIndex: 50 }}>
      {room ? <ConnectedState /> : <DormantButton />}
    </div>
  );
}
