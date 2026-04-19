import { useState, useEffect } from 'react';
import { useParams, useLocation } from 'wouter';
import { useGetSession, useListParticipants, useListSounds, useGetSessionStats } from '@workspace/api-client-react';
import { useWebSocket } from '@/hooks/use-websocket';
import { SoundPad } from '@/components/sound-pad';
import { SoundSearch } from '@/components/sound-search';
import { ParticipantList } from '@/components/participant-list';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Mic, Loader2, Copy, Check } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import type { Participant, SessionStats } from '@workspace/api-client-react';
import { getGetSessionQueryKey, getListParticipantsQueryKey, getGetSessionStatsQueryKey } from '@workspace/api-client-react';

export function Session() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  
  const [copied, setCopied] = useState(false);
  const [localParticipant, setLocalParticipant] = useState<Participant | null>(null);
  
  // Real-time state
  const [liveParticipants, setLiveParticipants] = useState<Participant[]>([]);
  const [liveStats, setLiveStats] = useState<SessionStats | null>(null);
  const [triggeredSoundEvent, setTriggeredSoundEvent] = useState<{ soundId: string, eventId: string } | null>(null);

  const { data: session, isLoading: sessionLoading, error: sessionError } = useGetSession(sessionId || '', {
    query: { enabled: !!sessionId, queryKey: getGetSessionQueryKey(sessionId || '') }
  });
  
  const { data: initialParticipants } = useListParticipants(sessionId || '', {
    query: { enabled: !!sessionId, queryKey: getListParticipantsQueryKey(sessionId || '') }
  });
  
  const { data: sounds } = useListSounds();
  
  const { data: initialStats } = useGetSessionStats(sessionId || '', {
    query: { enabled: !!sessionId, queryKey: getGetSessionStatsQueryKey(sessionId || '') }
  });

  useEffect(() => {
    if (initialParticipants) setLiveParticipants(initialParticipants);
  }, [initialParticipants]);

  useEffect(() => {
    if (initialStats) setLiveStats(initialStats);
  }, [initialStats]);

  useEffect(() => {
    if (sessionId) {
      const storedStr = localStorage.getItem(`participant_${sessionId}`);
      if (storedStr) {
        try {
          setLocalParticipant(JSON.parse(storedStr));
        } catch (e) {
          console.error(e);
        }
      }
    }
  }, [sessionId]);

  const { isConnected, sendTrigger, sendMicRequest } = useWebSocket({
    sessionId,
    participantId: localParticipant?.id,
    onMessage: (msg) => {
      switch (msg.type) {
        case 'sound_trigger':
          setTriggeredSoundEvent({ soundId: msg.soundId, eventId: `${msg.soundId}-${Date.now()}` });
          break;
        case 'participant_joined':
          setLiveParticipants(prev => {
            if (prev.find(p => p.id === msg.participant.id)) return prev;
            return [...prev, msg.participant];
          });
          break;
        case 'participant_left':
          setLiveParticipants(prev => prev.filter(p => p.id !== msg.participantId));
          break;
        case 'mic_status_change':
          setLiveParticipants(prev => prev.map(p => 
            p.id === msg.participantId ? { ...p, isMicActive: msg.isMicActive } : p
          ));
          if (localParticipant?.id === msg.participantId) {
            setLocalParticipant(prev => prev ? { ...prev, isMicActive: msg.isMicActive } : null);
            localStorage.setItem(`participant_${sessionId}`, JSON.stringify({ ...localParticipant, isMicActive: msg.isMicActive }));
            toast({
              title: msg.isMicActive ? "Mic activated" : "Mic muted",
              description: msg.isMicActive ? "You are now live!" : "Your mic has been muted.",
            });
          }
          break;
        case 'session_stats':
          setLiveStats(msg.stats);
          break;
      }
    }
  });

  const handleCopyCode = () => {
    if (session?.joinCode) {
      navigator.clipboard.writeText(session.joinCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      toast({ title: "Code copied", description: "Session code copied to clipboard" });
    }
  };

  const handleRequestMic = () => {
    if (localParticipant) {
      sendMicRequest(localParticipant.id);
      toast({ title: "Mic requested", description: "Waiting for host approval..." });
    }
  };

  if (sessionLoading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (sessionError || !session) {
    return (
      <div className="flex h-screen flex-col items-center justify-center p-4">
        <Card className="w-full max-w-md border-destructive">
          <CardHeader>
            <CardTitle className="text-destructive">Session Not Found</CardTitle>
            <CardDescription>This session may have ended or does not exist.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button className="w-full" onClick={() => setLocation('/')}>Return Home</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex h-[100dvh] flex-col md:flex-row bg-background overflow-hidden">
      {/* Main Sound Grid Area */}
      <div className="flex-1 flex flex-col min-h-0 relative">
        <div className="absolute top-0 right-0 p-4 z-10 flex items-center gap-2">
          <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-500 shadow-[0_0_10px_rgba(34,197,94,0.5)]' : 'bg-red-500'} animate-pulse`} />
          <span className="text-xs font-mono text-white/50">{isConnected ? 'LIVE' : 'OFFLINE'}</span>
        </div>

        <div className="p-6 pb-2">
          <h2 className="text-2xl font-bold">{session.name}</h2>
          <div className="flex items-center gap-4 mt-2">
            <div className="flex items-center gap-2 bg-white/5 px-3 py-1.5 rounded-md border border-white/10">
              <span className="text-xs text-white/50 uppercase tracking-widest">Code</span>
              <span className="font-mono text-lg font-bold tracking-widest text-primary">{session.joinCode}</span>
              <Button variant="ghost" size="icon" className="h-6 w-6 ml-1" onClick={handleCopyCode}>
                {copied ? <Check className="h-3 w-3 text-green-500" /> : <Copy className="h-3 w-3 text-white/70" />}
              </Button>
            </div>
            
            {localParticipant?.role === 'listener' && (
              <Button variant="outline" size="sm" className="h-9" onClick={handleRequestMic}>
                <Mic className="h-4 w-4 mr-2" />
                Request Mic
              </Button>
            )}

            <SoundSearch
              triggerLabel="Search"
              onSelect={(s) => {
                if (localParticipant && isConnected) {
                  sendTrigger(s.id, localParticipant.id);
                }
                setTriggeredSoundEvent({ soundId: s.id, eventId: `${s.id}-${Date.now()}` });
              }}
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-6 pt-2">
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {sounds?.map(sound => (
              <SoundPad 
                key={sound.id}
                sound={sound}
                onTrigger={() => {
                  if (localParticipant) {
                    sendTrigger(sound.id, localParticipant.id);
                  }
                }}
                triggeredByEvent={triggeredSoundEvent?.soundId === sound.id ? triggeredSoundEvent.eventId : undefined}
                disabled={!isConnected}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Sidebar Area */}
      <div className="w-full md:w-80 border-t md:border-t-0 md:border-l border-white/10 bg-black/20 flex flex-col h-[30vh] md:h-full">
        <div className="p-4 flex-1 overflow-y-auto">
          <ParticipantList participants={liveParticipants} />
        </div>
        
        {liveStats && (
          <div className="p-4 border-t border-white/10 bg-black/40">
            <h3 className="text-xs font-medium text-white/50 uppercase tracking-wider mb-3">Session Stats</h3>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <div className="bg-white/5 p-2 rounded border border-white/5">
                <div className="text-white/50 text-xs">Total Played</div>
                <div className="font-mono font-bold text-lg">{liveStats.soundsPlayedTotal}</div>
              </div>
              <div className="bg-white/5 p-2 rounded border border-white/5">
                <div className="text-white/50 text-xs">Uptime (s)</div>
                <div className="font-mono font-bold text-lg">{liveStats.uptimeSeconds}</div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}