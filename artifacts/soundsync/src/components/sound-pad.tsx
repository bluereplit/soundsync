import { useState, useEffect, useCallback, useRef } from 'react';
import { cn } from '@/lib/utils';
import type { Sound } from '@workspace/api-client-react';

interface SoundPadProps {
  sound: Sound;
  onTrigger?: () => void;
  triggeredByEvent?: string; // id of event to trigger pulse
  disabled?: boolean;
}

function playSound(sound: Sound): HTMLAudioElement | null {
  if (!sound.url) return null;
  const audio = new Audio(sound.url);
  audio.volume = sound.volume ?? 1;
  const start = Math.max(0, sound.startTime ?? 0);
  const end = sound.endTime != null && sound.endTime > start ? sound.endTime : null;

  const begin = () => {
    try {
      if (start > 0) audio.currentTime = start;
    } catch {
      /* may not be seekable yet */
    }
    audio.play().catch((e) => console.error("Audio playback failed", e));
  };

  if (audio.readyState >= 1) {
    begin();
  } else {
    audio.addEventListener("loadedmetadata", begin, { once: true });
  }

  if (end != null) {
    const onTime = () => {
      if (audio.currentTime >= end) {
        audio.pause();
        audio.removeEventListener("timeupdate", onTime);
      }
    };
    audio.addEventListener("timeupdate", onTime);
  }

  return audio;
}

export function SoundPad({ sound, onTrigger, triggeredByEvent, disabled }: SoundPadProps) {
  const [isPulsing, setIsPulsing] = useState(false);
  const lastEventRef = useRef<string | undefined>(undefined);

  const trigger = useCallback(() => {
    if (disabled) return;
    setIsPulsing(true);
    if (onTrigger) onTrigger();
    playSound(sound);
    setTimeout(() => setIsPulsing(false), 300);
  }, [disabled, onTrigger, sound]);

  // Handle external WS triggers — only react to a NEW eventId
  useEffect(() => {
    if (!triggeredByEvent || triggeredByEvent === lastEventRef.current) return;
    lastEventRef.current = triggeredByEvent;
    setIsPulsing(true);
    playSound(sound);
    const t = setTimeout(() => setIsPulsing(false), 300);
    return () => clearTimeout(t);
  }, [triggeredByEvent, sound]);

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
      <span className="text-xs font-mono font-medium tracking-wider uppercase text-white/70 text-center">
        {sound.name}
      </span>
      {sound.tags && sound.tags.length > 0 && (
        <span className="mt-1 text-[10px] text-white/40 truncate max-w-full">
          {sound.tags.slice(0, 2).join(" · ")}
        </span>
      )}
      {isPulsing && (
        <div
          className="absolute inset-0 rounded-xl opacity-50 pointer-events-none"
          style={{ backgroundColor: sound.color || 'var(--primary)' }}
        />
      )}
    </button>
  );
}
