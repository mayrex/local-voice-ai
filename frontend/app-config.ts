export interface AppConfig {
  pageTitle: string;
  pageDescription: string;

  supportsChatInput: boolean;
  supportsVideoInput: boolean;
  supportsScreenShare: boolean;
  isPreConnectBufferEnabled: boolean;

  startButtonText: string;
  accent?: string;
  accentDark?: string;

  // for LiveKit Cloud Sandbox
  sandboxId?: string;
  agentName?: string;
}

export const APP_CONFIG_DEFAULTS: AppConfig = {
  pageTitle: 'Jarvis',
  pageDescription: 'Jarvis, il tuo assistente vocale personale',

  supportsChatInput: true,
  // Off: Jarvis captures the desktop himself (agent.py) and never reads these tracks.
  supportsVideoInput: false,
  supportsScreenShare: false,
  isPreConnectBufferEnabled: true,

  startButtonText: 'Parla con Jarvis',

  // for LiveKit Cloud Sandbox
  sandboxId: undefined,
  agentName: undefined,
};
