import { useEffect, useMemo, useRef, useState } from "react";
import { Mic, Search, X, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useSearchSounds, useListSoundTags } from "@workspace/api-client-react";
import type { Sound } from "@workspace/api-client-react";
import { cn } from "@/lib/utils";

interface SoundSearchProps {
  onSelect: (sound: Sound) => void;
  triggerLabel?: string;
}

// SpeechRecognition types are not in lib.dom for all envs.
type SR = typeof window extends { webkitSpeechRecognition: infer T } ? T : never;
function getSpeechRecognition(): { new (): unknown } | null {
  const w = window as unknown as Record<string, unknown>;
  return (
    (w.SpeechRecognition as { new (): unknown } | undefined) ??
    (w.webkitSpeechRecognition as { new (): unknown } | undefined) ??
    null
  );
}

export function SoundSearch({ onSelect, triggerLabel = "Search sounds" }: SoundSearchProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const recognitionRef = useRef<unknown>(null);

  const { data: results, isLoading } = useSearchSounds(
    { q: query },
    { query: { enabled: query.trim().length > 0 } },
  );
  const { data: tags } = useListSoundTags({ query: { enabled: open } });

  const popularTags = useMemo(() => (tags ?? []).slice(0, 12), [tags]);
  const trimmed = query.trim();

  const stopListening = () => {
    const r = recognitionRef.current as { stop?: () => void } | null;
    try {
      r?.stop?.();
    } catch {
      /* noop */
    }
    setListening(false);
  };

  const startVoice = () => {
    setVoiceError(null);
    const Ctor = getSpeechRecognition();
    if (!Ctor) {
      setVoiceError("Voice search isn't supported in this browser. Try Chrome on Android.");
      return;
    }
    try {
      const recognition = new Ctor() as {
        lang: string;
        continuous: boolean;
        interimResults: boolean;
        start: () => void;
        stop: () => void;
        onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: ((e: { error?: string }) => void) | null;
        onend: (() => void) | null;
      };
      recognition.lang = navigator.language || "en-US";
      recognition.continuous = false;
      recognition.interimResults = true;
      recognition.onresult = (event) => {
        let transcript = "";
        for (let i = 0; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript;
        }
        setQuery(transcript);
      };
      recognition.onerror = (e) => {
        setVoiceError(e.error ? `Voice error: ${e.error}` : "Voice recognition failed");
        setListening(false);
      };
      recognition.onend = () => setListening(false);
      recognitionRef.current = recognition;
      recognition.start();
      setListening(true);
    } catch (err) {
      setVoiceError("Could not start voice recognition");
      console.error(err);
    }
  };

  useEffect(() => {
    if (!open) {
      stopListening();
      setVoiceError(null);
    }
  }, [open]);

  const pickSound = (s: Sound) => {
    onSelect(s);
    setOpen(false);
    setQuery("");
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="h-9" data-testid="open-sound-search">
          <Search className="h-4 w-4 mr-2" />
          {triggerLabel}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-xl bg-background border-white/10">
        <DialogHeader>
          <DialogTitle>Find a sound</DialogTitle>
        </DialogHeader>

        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-white/40" />
            <Input
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name, tag, or description"
              className="pl-9 pr-9"
              data-testid="sound-search-input"
            />
            {query && (
              <button
                onClick={() => setQuery("")}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-white/40 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
          <Button
            type="button"
            variant={listening ? "default" : "outline"}
            size="icon"
            onClick={listening ? stopListening : startVoice}
            className={cn("h-9 w-9", listening && "animate-pulse")}
            data-testid="sound-search-mic"
            title="Voice search"
          >
            <Mic className="h-4 w-4" />
          </Button>
        </div>

        {voiceError && (
          <p className="text-xs text-amber-400">{voiceError}</p>
        )}

        {!trimmed && popularTags.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs text-white/50 uppercase tracking-wider">Popular tags</p>
            <div className="flex flex-wrap gap-2">
              {popularTags.map((t) => (
                <button
                  key={t.tag}
                  onClick={() => setQuery(t.tag)}
                  className="text-xs bg-white/5 hover:bg-white/10 border border-white/10 px-2 py-1 rounded-md"
                  data-testid={`tag-chip-${t.tag}`}
                >
                  {t.tag} <span className="text-white/40">· {t.count}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="max-h-[50vh] overflow-y-auto space-y-2 pr-1">
          {trimmed && isLoading && (
            <div className="flex items-center gap-2 text-white/50 text-sm">
              <Loader2 className="h-4 w-4 animate-spin" /> Searching…
            </div>
          )}
          {trimmed && !isLoading && results && results.length === 0 && (
            <p className="text-sm text-white/50">No sounds matched “{trimmed}”.</p>
          )}
          {results?.map((s) => (
            <button
              key={s.id}
              onClick={() => pickSound(s)}
              className="w-full flex items-center gap-3 p-2 rounded-md bg-white/5 hover:bg-white/10 border border-white/10 text-left"
              data-testid={`search-result-${s.id}`}
            >
              <div className="text-2xl">{s.emoji}</div>
              <div className="flex-1 min-w-0">
                <div className="font-medium truncate">{s.name}</div>
                {s.description && (
                  <div className="text-xs text-white/50 truncate">{s.description}</div>
                )}
                {s.tags && s.tags.length > 0 && (
                  <div className="text-[10px] text-white/40 mt-0.5 truncate">
                    {s.tags.join(" · ")}
                  </div>
                )}
              </div>
              <div
                className="w-1 h-8 rounded-full"
                style={{ backgroundColor: s.color || "#8b5cf6" }}
              />
            </button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
