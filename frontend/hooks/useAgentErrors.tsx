import { useEffect } from 'react';
import { useAgent, useSessionContext } from '@livekit/components-react';
import { toastAlert } from '@/components/livekit/alert-toast';
import { IF_IT_PERSISTS } from '@/lib/copy';

export function useAgentErrors() {
  const agent = useAgent();
  const { isConnected, end } = useSessionContext();

  useEffect(() => {
    if (isConnected && agent.state === 'failed') {
      console.error('Call failed:', agent.failureReasons); // the SDK's reasons are in English
      toastAlert({
        title: 'La conversazione si è interrotta',
        description: `Jarvis non risponde. Riprova tra qualche secondo. ${IF_IT_PERSISTS}`,
      });

      end();
    }
  }, [agent, isConnected, end]);
}
