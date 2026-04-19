import { useState, useEffect } from 'react';
import { useParams, useLocation } from 'wouter';
import { 
  useGetSession, 
  useListParticipants, 
  useListSounds, 
  useGetSessionStats,
  useListStreamingConnectors,
  useToggleStreamingConnector
} from '@workspace/api-client-react';
import { useWebSocket } from '@/hooks/use-websocket';
import { SoundPad } from '@/components/sound-pad';
import { SoundSearch } from '@/components/sound-search';
import { ParticipantList } from '@/components/participant-list';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { Mic, Loader2, Copy, Check, SlidersHorizontal, Settings, Radio } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import type { Participant, SessionStats } from '@workspace/api-client-react';
import { getGetSessionQueryKey, getListParticipantsQueryKey, getGetSessionStatsQueryKey } from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';
import { getListStreamingConnectorsQueryKey } from '@workspace/api-client-react';

export function Dashboard() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  const [copied, setCopied] = useState(false);
  const [localParticipant, setLocalParticipant] = useState<Participant | null>(null);
  
  const [liveParticipants, setLiveParticipants] = useState<Participant[]>([]);
  const [liveStats, setLiveStats] = useState<SessionStats | null>(null);
  const [triggeredSoundEvent, setTriggeredSoundEvent] = useState<{ soundId: string, eventId: string } | null>(null);
  const [micRequests, setMicRequests] = useState<{ participantId: string, displayName: string }[]>([]);

  const [masterVolume, setMasterVolume] = useState([100]);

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

  const { data: connectors } = useListStreamingConnectors();
  const toggleConnector = useToggleStreamingConnector();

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

  const { isConnected, sendTrigger } = useWebSocket({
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
          setMicRequests(prev => prev.filter(req => req.participantId !== msg.participantId));
          break;
        case 'mic_status_change':
          setLiveParticipants(prev => prev.map(p => 
            p.id === msg.participantId ? { ...p, isMicActive: msg.isMicActive } : p
          ));
          break;
        case 'session_stats':
          setLiveStats(msg.stats);
          break;
        case 'mic_request':
          setMicRequests(prev => {
            if (prev.find(r => r.participantId === msg.participantId)) return prev;
            toast({
              title: "Mic Request",
              description: `${msg.displayName} is requesting mic access`,
            });
            return [...prev, { participantId: msg.participantId, displayName: msg.displayName }];
          });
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

  const handleToggleConnector = (id: string, active: boolean) => {
    toggleConnector.mutate({ connectorId: id, data: { active } }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getListStreamingConnectorsQueryKey() });
        toast({ title: active ? "Connector active" : "Connector stopped" });
      }
    });
  };

  const approveMic = (participantId: string) => {
    // In a real app, this would hit an API endpoint to grant mic access.
    // For now, we'll just clear it from the queue and toast.
    setMicRequests(prev => prev.filter(r => r.participantId !== participantId));
    toast({ title: "Mic approved", description: "Request granted" });
  };

  const denyMic = (participantId: string) => {
    setMicRequests(prev => prev.filter(r => r.participantId !== participantId));
    toast({ title: "Mic denied" });
  };

  if (sessionLoading) {
    return <div className="flex h-screen items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>;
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
    <div className="flex h-[100dvh] flex-col bg-background overflow-hidden text-sm">
      {/* Top Bar - Mixer Console style */}
      <div className="h-16 border-b border-white/10 bg-black/40 flex items-center justify-between px-4">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 text-primary font-bold tracking-widest uppercase">
            <SlidersHorizontal className="h-5 w-5" />
            <span>Master Deck</span>
          </div>
          <div className="h-6 w-px bg-white/10 mx-2" />
          <h2 className="font-medium">{session.name}</h2>
          <div className="flex items-center gap-2 bg-white/5 px-2 py-1 rounded border border-white/10">
            <span className="text-[10px] text-white/50 uppercase tracking-widest">Code</span>
            <span className="font-mono font-bold text-primary">{session.joinCode}</span>
            <Button variant="ghost" size="icon" className="h-5 w-5" onClick={handleCopyCode}>
              {copied ? <Check className="h-3 w-3 text-green-500" /> : <Copy className="h-3 w-3 text-white/70" />}
            </Button>
          </div>
        </div>

        <div className="flex items-center gap-6">
          <div className="flex items-center gap-3">
            <span className="text-[10px] text-white/50 uppercase tracking-widest w-16 text-right">Master Vol</span>
            <Slider 
              value={masterVolume} 
              onValueChange={setMasterVolume} 
              max={100} step={1} 
              className="w-32" 
            />
            <span className="font-mono w-8">{masterVolume[0]}</span>
          </div>
          
          <SoundSearch
            triggerLabel="Search"
            onSelect={(s) => {
              if (localParticipant && isConnected) {
                sendTrigger(s.id, localParticipant.id);
              }
              setTriggeredSoundEvent({ soundId: s.id, eventId: `${s.id}-${Date.now()}` });
            }}
          />

          <Button variant="outline" size="sm" onClick={() => setLocation('/admin')}>
            <Settings className="h-4 w-4 mr-2" />
            Library
          </Button>

          <div className="flex items-center gap-2">
            <div className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-500 shadow-[0_0_10px_rgba(34,197,94,0.5)]' : 'bg-red-500'} animate-pulse`} />
            <span className="text-[10px] font-mono text-white/50">{isConnected ? 'LIVE' : 'OFFLINE'}</span>
          </div>
        </div>
      </div>

      <div className="flex-1 flex overflow-hidden">
        {/* Main Deck */}
        <div className="flex-1 flex flex-col min-w-0 border-r border-white/10 p-4 overflow-y-auto">
          <h3 className="text-xs font-medium text-white/50 uppercase tracking-wider mb-4">Sound Board</h3>
          <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8 gap-4">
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

        {/* Sidebar Controls */}
        <div className="w-80 flex flex-col bg-black/20 shrink-0">
          <div className="flex-1 p-4 overflow-y-auto border-b border-white/10">
            <ParticipantList participants={liveParticipants} />
          </div>

          {micRequests.length > 0 && (
            <div className="p-4 border-b border-white/10 bg-accent/10">
              <h3 className="text-xs font-medium text-accent uppercase tracking-wider mb-3">Mic Requests</h3>
              <div className="space-y-2">
                {micRequests.map(req => (
                  <div key={req.participantId} className="flex items-center justify-between bg-black/40 p-2 rounded border border-accent/20">
                    <span className="font-medium truncate">{req.displayName}</span>
                    <div className="flex gap-1 shrink-0">
                      <Button size="icon" variant="ghost" className="h-6 w-6 text-green-500" onClick={() => approveMic(req.participantId)}>
                        <Check className="h-3 w-3" />
                      </Button>
                      <Button size="icon" variant="ghost" className="h-6 w-6 text-destructive" onClick={() => denyMic(req.participantId)}>
                        X
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="p-4 border-b border-white/10">
             <h3 className="text-xs font-medium text-white/50 uppercase tracking-wider mb-3">Streaming Connectors</h3>
             <div className="space-y-3">
               {connectors?.map(conn => (
                 <div key={conn.id} className="flex items-center justify-between bg-white/5 p-2 rounded border border-white/10">
                   <div className="flex items-center gap-2">
                     <Radio className={`h-4 w-4 ${conn.isActive ? 'text-green-500 animate-pulse' : 'text-white/30'}`} />
                     <div>
                       <div className="text-xs font-medium">{conn.name}</div>
                       <div className="text-[10px] text-white/50 uppercase">{conn.type}</div>
                     </div>
                   </div>
                   <Switch 
                     checked={conn.isActive} 
                     onCheckedChange={(checked) => handleToggleConnector(conn.id, checked)}
                     disabled={toggleConnector.isPending}
                   />
                 </div>
               ))}
               {connectors?.length === 0 && (
                 <div className="text-xs text-white/50 italic">No connectors configured.</div>
               )}
             </div>
          </div>

          {liveStats && (
            <div className="p-4 bg-black/40">
              <div className="grid grid-cols-2 gap-2">
                <div className="bg-white/5 p-2 rounded border border-white/5">
                  <div className="text-white/50 text-[10px] uppercase tracking-wider">Total Played</div>
                  <div className="font-mono font-bold text-base">{liveStats.soundsPlayedTotal}</div>
                </div>
                <div className="bg-white/5 p-2 rounded border border-white/5">
                  <div className="text-white/50 text-[10px] uppercase tracking-wider">Uptime (s)</div>
                  <div className="font-mono font-bold text-base">{liveStats.uptimeSeconds}</div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}