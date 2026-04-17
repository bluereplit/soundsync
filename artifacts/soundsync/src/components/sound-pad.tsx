import { useState, useEffect, useCallback } from 'react';
import { cn } from '@/lib/utils';
import type { Sound } from '@workspace/api-client-react';

interface SoundPadProps {
  sound: Sound;
  onTrigger?: () => void;
  triggeredByEvent?: string; // id of event to trigger pulse
  disabled?: boolean;
}

export function SoundPad({ sound, onTrigger, triggeredByEvent, disabled }: SoundPadProps) {
  const [isPulsing, setIsPulsing] = useState(false);

  const trigger = useCallback(() => {
    if (disabled) return;
    setIsPulsing(true);
    if (onTrigger) onTrigger();
    
    // Play audio locally if url is present
    if (sound.url) {
      const audio = new Audio(sound.url);
      audio.volume = sound.volume ?? 1;
      audio.play().catch(e => console.error("Audio playback failed", e));
    }

    setTimeout(() => setIsPulsing(false), 300);
  }, [disabled, onTrigger, sound.url, sound.volume]);

  // Handle external WS triggers
  useEffect(() => {
    if (!triggeredByEvent) return;
    setIsPulsing(true);
    if (sound.url) {
      const audio = new Audio(sound.url);
      audio.volume = sound.volume ?? 1;
      audio.play().catch(e => console.error("Audio playback failed", e));
    }
    const t = setTimeout(() => setIsPulsing(false), 300);
    return () => clearTimeout(t);
  }, [triggeredByEvent, sound.url, sound.volume]);

  return (
    <button
      onClick={trigger}
      disabled={disabled}
      className={cn(
        "relative flex flex-col items-center justify-center p-4 rounded-xl border border-white/5 bg-white/5 backdrop-blur-sm transition-all select-none touch-manipulation cursor-pointer",
        !disabled && "hover:bg-white/10 active:scale-95",
        isPulsing && "animate-sound-pulse bg-white/20 border-white/20",
        disabled && "opacity-50 cursor-not-allowed"
      )}
      style={{
        boxShadow: isPulsing && sound.color ? `0 0 20px ${sound.color}80, inset 0 0 20px ${sound.color}40` : undefined,
        borderColor: isPulsing && sound.color ? sound.color : undefined
      }}
      data-testid={`sound-pad-${sound.id}`}
    >
      <span className="text-4xl sm:text-5xl mb-2">{sound.emoji}</span>
      <span className="text-xs font-mono font-medium tracking-wider uppercase text-white/70">
        {sound.name}
      </span>
      {isPulsing && (
        <div 
          className="absolute inset-0 rounded-xl opacity-50"
          style={{ backgroundColor: sound.color || 'var(--primary)' }}
        />
      )}
    </button>
  );
}