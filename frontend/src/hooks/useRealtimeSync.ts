import { useEffect } from 'react';

export function useRealtimeSync(onUpdate: () => void) {
  useEffect(() => {
    // Initial load
    onUpdate();

    // Connect to Server-Sent Events stream
    const eventSource = new EventSource('http://localhost:3001/api/stream');

    eventSource.onmessage = (event) => {
      if (event.data === 'update') {
        onUpdate();
      }
    };

    eventSource.onerror = (error) => {
      console.error('SSE Error:', error);
      eventSource.close();
      // Optionally reconnect or fallback here
    };

    return () => {
      eventSource.close();
    };
  }, [onUpdate]);
}
