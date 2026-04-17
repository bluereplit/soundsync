import { useEffect, useRef, useState, useCallback } from 'react';
import type { Participant, SessionStats } from '@workspace/api-client-react';

type WebSocketMessage = 
  | { type: "sound_trigger"; soundId: string; triggeredBy: string; participantId: string }
  | { type: "participant_joined"; participant: Participant }
  | { type: "participant_left"; participantId: string }
  | { type: "mic_request"; participantId: string; displayName: string }
  | { type: "mic_status_change"; participantId: string; isMicActive: boolean }
  | { type: "session_stats"; stats: SessionStats };

interface UseWebSocketProps {
  sessionId?: string;
  onMessage?: (msg: WebSocketMessage) => void;
}

export function useWebSocket({ sessionId, onMessage }: UseWebSocketProps) {
  const [isConnected, setIsConnected] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);
  const onMessageRef = useRef(onMessage);

  useEffect(() => {
    onMessageRef.current = onMessage;
  }, [onMessage]);

  useEffect(() => {
    if (!sessionId) return;

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws?sessionId=${sessionId}`;
    
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => setIsConnected(true);
    ws.onclose = () => setIsConnected(false);
    ws.onerror = (error) => console.error("WebSocket error:", error);
    
    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data) as WebSocketMessage;
        if (onMessageRef.current) {
          onMessageRef.current(msg);
        }
      } catch (e) {
        console.error("Failed to parse WS message", e);
      }
    };

    return () => {
      ws.close();
      wsRef.current = null;
    };
  }, [sessionId]);

  const sendTrigger = useCallback((soundId: string, participantId: string) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: "trigger_sound", soundId, sessionId, participantId }));
    }
  }, [sessionId]);

  const sendMicRequest = useCallback((participantId: string) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: "request_mic", sessionId, participantId }));
    }
  }, [sessionId]);

  return { isConnected, sendTrigger, sendMicRequest };
}