import { Mic, MicOff, Headphones, SlidersHorizontal } from 'lucide-react';
import type { Participant } from '@workspace/api-client-react';
import { Badge } from '@/components/ui/badge';

export function ParticipantList({ participants }: { participants: Participant[] }) {
  const getRoleIcon = (role: string) => {
    switch (role) {
      case 'listener': return <Headphones className="h-4 w-4" />;
      case 'performer': return <Mic className="h-4 w-4" />;
      case 'musician': return <SlidersHorizontal className="h-4 w-4" />;
      default: return <Headphones className="h-4 w-4" />;
    }
  };

  return (
    <div className="space-y-2">
      <h3 className="text-sm font-medium text-white/50 uppercase tracking-wider mb-4">
        Participants ({participants.length})
      </h3>
      <div className="space-y-1 max-h-[300px] overflow-y-auto pr-2">
        {participants.map(p => (
          <div 
            key={p.id} 
            className="flex items-center justify-between p-2 rounded-md bg-white/5 border border-white/5"
            data-testid={`participant-${p.id}`}
          >
            <div className="flex items-center gap-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white/70">
                {getRoleIcon(p.role)}
              </div>
              <div>
                <div className="text-sm font-medium">{p.displayName}</div>
                <div className="text-xs text-white/50 capitalize">{p.role}</div>
              </div>
            </div>
            
            {p.role !== 'listener' && (
              <Badge variant={p.isMicActive ? "default" : "secondary"} className="h-6">
                {p.isMicActive ? <Mic className="h-3 w-3 mr-1" /> : <MicOff className="h-3 w-3 mr-1" />}
                {p.isMicActive ? 'Live' : 'Muted'}
              </Badge>
            )}
          </div>
        ))}
        {participants.length === 0 && (
          <div className="text-sm text-white/50 italic text-center p-4">
            No participants yet
          </div>
        )}
      </div>
    </div>
  );
}