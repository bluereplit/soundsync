import { useState } from 'react';
import {
  useListSounds,
  useCreateSound,
  useDeleteSound,
  useListStreamingConnectors,
  useCreateStreamingConnector,
  useDeleteStreamingConnector,
} from '@workspace/api-client-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Trash2, Loader2, ArrowLeft, Plus, Upload, Tag } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useQueryClient } from '@tanstack/react-query';
import { getListSoundsQueryKey, getListStreamingConnectorsQueryKey } from '@workspace/api-client-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

type StreamingType = 'icecast' | 'rtmp' | 'hls';

const API_BASE = (import.meta.env.VITE_API_URL ?? '/api').replace(/\/$/, '');

export function Admin() {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: sounds, isLoading: soundsLoading } = useListSounds();
  const { data: connectors, isLoading: connectorsLoading } = useListStreamingConnectors();

  const createSound = useCreateSound();
  const deleteSound = useDeleteSound();
  const createConnector = useCreateStreamingConnector();
  const deleteConnector = useDeleteStreamingConnector();

  const [newSound, setNewSound] = useState({
    name: '',
    emoji: '🎵',
    url: '',
    category: 'drums',
    color: '#8b5cf6',
    volume: 1,
    description: '',
    tags: '',
    startTime: 0,
    endTime: '' as number | '',
  });

  const [upload, setUpload] = useState({
    name: '',
    emoji: '🎵',
    category: 'general',
    color: '#8b5cf6',
    description: '',
    tags: '',
    startTime: 0,
    endTime: '' as number | '',
    audio: null as File | null,
    sidecar: null as File | null,
  });
  const [uploading, setUploading] = useState(false);

  const [newConnector, setNewConnector] = useState({
    name: '',
    type: 'icecast' as StreamingType,
    url: '',
    mountPoint: '',
    password: '',
  });

  const parseTags = (raw: string): string[] =>
    raw
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);

  const handleCreateSound = (e: React.FormEvent) => {
    e.preventDefault();
    createSound.mutate(
      {
        data: {
          name: newSound.name,
          emoji: newSound.emoji,
          url: newSound.url,
          category: newSound.category,
          color: newSound.color,
          volume: newSound.volume,
          description: newSound.description || undefined,
          tags: parseTags(newSound.tags),
          startTime: newSound.startTime || 0,
          endTime: newSound.endTime === '' ? undefined : Number(newSound.endTime),
        },
      },
      {
        onSuccess: () => {
          toast({ title: 'Sound added' });
          queryClient.invalidateQueries({ queryKey: getListSoundsQueryKey() });
          setNewSound({
            name: '',
            emoji: '🎵',
            url: '',
            category: 'drums',
            color: '#8b5cf6',
            volume: 1,
            description: '',
            tags: '',
            startTime: 0,
            endTime: '',
          });
        },
      },
    );
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!upload.audio) {
      toast({ title: 'Pick an audio file first', variant: 'destructive' });
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('audio', upload.audio);
      if (upload.sidecar) fd.append('sidecar', upload.sidecar);
      if (upload.name) fd.append('name', upload.name);
      fd.append('emoji', upload.emoji);
      fd.append('category', upload.category);
      fd.append('color', upload.color);
      if (upload.description) fd.append('description', upload.description);
      if (upload.tags) fd.append('tags', upload.tags);
      if (upload.startTime) fd.append('startTime', String(upload.startTime));
      if (upload.endTime !== '') fd.append('endTime', String(upload.endTime));
      const res = await fetch(`${API_BASE}/sounds/upload`, {
        method: 'POST',
        body: fd,
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Upload failed (${res.status})`);
      }
      toast({ title: 'Sound uploaded' });
      queryClient.invalidateQueries({ queryKey: getListSoundsQueryKey() });
      setUpload({
        name: '',
        emoji: '🎵',
        category: 'general',
        color: '#8b5cf6',
        description: '',
        tags: '',
        startTime: 0,
        endTime: '',
        audio: null,
        sidecar: null,
      });
      (document.getElementById('upload-audio-input') as HTMLInputElement | null) &&
        ((document.getElementById('upload-audio-input') as HTMLInputElement).value = '');
      (document.getElementById('upload-sidecar-input') as HTMLInputElement | null) &&
        ((document.getElementById('upload-sidecar-input') as HTMLInputElement).value = '');
    } catch (err) {
      toast({
        title: 'Upload failed',
        description: err instanceof Error ? err.message : 'Unknown error',
        variant: 'destructive',
      });
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteSound = (id: string) => {
    deleteSound.mutate(
      { soundId: id },
      {
        onSuccess: () => {
          toast({ title: 'Sound deleted' });
          queryClient.invalidateQueries({ queryKey: getListSoundsQueryKey() });
        },
      },
    );
  };

  const handleCreateConnector = (e: React.FormEvent) => {
    e.preventDefault();
    createConnector.mutate(
      { data: newConnector },
      {
        onSuccess: () => {
          toast({ title: 'Connector added' });
          queryClient.invalidateQueries({ queryKey: getListStreamingConnectorsQueryKey() });
          setNewConnector({ name: '', type: 'icecast', url: '', mountPoint: '', password: '' });
        },
      },
    );
  };

  const handleDeleteConnector = (id: string) => {
    deleteConnector.mutate(
      { connectorId: id },
      {
        onSuccess: () => {
          toast({ title: 'Connector deleted' });
          queryClient.invalidateQueries({ queryKey: getListStreamingConnectorsQueryKey() });
        },
      },
    );
  };

  return (
    <div className="min-h-[100dvh] bg-background p-4 md:p-8">
      <div className="max-w-6xl mx-auto space-y-8">
        <div className="flex items-center gap-4 border-b border-white/10 pb-4">
          <Button variant="ghost" size="icon" onClick={() => window.history.back()}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Sound Library &amp; Settings</h1>
            <p className="text-white/50 text-sm">Manage available sounds and streaming outputs</p>
          </div>
        </div>

        <Tabs defaultValue="sounds" className="w-full">
          <TabsList className="bg-white/5 mb-6">
            <TabsTrigger value="sounds">Sounds</TabsTrigger>
            <TabsTrigger value="connectors">Connectors</TabsTrigger>
          </TabsList>

          <TabsContent value="sounds" className="space-y-6">
            <Card className="bg-black/40 border-white/10">
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Upload className="h-5 w-5" /> Upload audio file
                </CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleUpload} className="grid grid-cols-1 md:grid-cols-6 gap-4 items-end">
                  <div className="space-y-2 md:col-span-3">
                    <Label>Audio file (mp3, ogg, wav…)</Label>
                    <Input
                      id="upload-audio-input"
                      type="file"
                      accept="audio/*"
                      onChange={(e) => setUpload({ ...upload, audio: e.target.files?.[0] ?? null })}
                      required
                    />
                  </div>
                  <div className="space-y-2 md:col-span-3">
                    <Label>Sidecar JSON (optional — tags, description, start/end)</Label>
                    <Input
                      id="upload-sidecar-input"
                      type="file"
                      accept="application/json,.json"
                      onChange={(e) => setUpload({ ...upload, sidecar: e.target.files?.[0] ?? null })}
                    />
                  </div>
                  <div className="space-y-2 md:col-span-2">
                    <Label>Name (defaults to filename)</Label>
                    <Input value={upload.name} onChange={(e) => setUpload({ ...upload, name: e.target.value })} placeholder="Optional override" />
                  </div>
                  <div className="space-y-2">
                    <Label>Emoji</Label>
                    <Input value={upload.emoji} onChange={(e) => setUpload({ ...upload, emoji: e.target.value })} />
                  </div>
                  <div className="space-y-2">
                    <Label>Category</Label>
                    <Input value={upload.category} onChange={(e) => setUpload({ ...upload, category: e.target.value })} />
                  </div>
                  <div className="space-y-2">
                    <Label>Color</Label>
                    <Input type="color" value={upload.color} onChange={(e) => setUpload({ ...upload, color: e.target.value })} className="h-10 w-full p-1" />
                  </div>
                  <div className="space-y-2">
                    <Label>Start (s)</Label>
                    <Input type="number" min={0} step="0.01" value={upload.startTime} onChange={(e) => setUpload({ ...upload, startTime: Number(e.target.value) })} />
                  </div>
                  <div className="space-y-2 md:col-span-3">
                    <Label>Tags (comma separated)</Label>
                    <Input value={upload.tags} onChange={(e) => setUpload({ ...upload, tags: e.target.value })} placeholder="laugh, crowd, cheer" />
                  </div>
                  <div className="space-y-2 md:col-span-2">
                    <Label>End (s, blank = full clip)</Label>
                    <Input type="number" min={0} step="0.01" value={upload.endTime} onChange={(e) => setUpload({ ...upload, endTime: e.target.value === '' ? '' : Number(e.target.value) })} />
                  </div>
                  <div className="space-y-2 md:col-span-6">
                    <Label>Description</Label>
                    <Textarea rows={2} value={upload.description} onChange={(e) => setUpload({ ...upload, description: e.target.value })} placeholder="Short description of the sound" />
                  </div>
                  <Button type="submit" disabled={uploading} className="md:col-span-6">
                    {uploading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Upload className="h-4 w-4 mr-2" />}
                    Upload sound
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card className="bg-black/40 border-white/10">
              <CardHeader>
                <CardTitle className="text-lg">Add sound by URL</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleCreateSound} className="grid grid-cols-1 md:grid-cols-6 gap-4 items-end">
                  <div className="space-y-2 md:col-span-2">
                    <Label>Name</Label>
                    <Input value={newSound.name} onChange={(e) => setNewSound({ ...newSound, name: e.target.value })} placeholder="e.g. Kick Drum" required />
                  </div>
                  <div className="space-y-2">
                    <Label>Emoji</Label>
                    <Input value={newSound.emoji} onChange={(e) => setNewSound({ ...newSound, emoji: e.target.value })} required />
                  </div>
                  <div className="space-y-2 md:col-span-3">
                    <Label>Audio URL</Label>
                    <Input value={newSound.url} onChange={(e) => setNewSound({ ...newSound, url: e.target.value })} placeholder="https://..." required />
                  </div>
                  <div className="space-y-2 md:col-span-2">
                    <Label>Category</Label>
                    <Input value={newSound.category} onChange={(e) => setNewSound({ ...newSound, category: e.target.value })} required />
                  </div>
                  <div className="space-y-2">
                    <Label>Color</Label>
                    <Input type="color" value={newSound.color} onChange={(e) => setNewSound({ ...newSound, color: e.target.value })} className="h-10 w-full p-1" />
                  </div>
                  <div className="space-y-2">
                    <Label>Start (s)</Label>
                    <Input type="number" min={0} step="0.01" value={newSound.startTime} onChange={(e) => setNewSound({ ...newSound, startTime: Number(e.target.value) })} />
                  </div>
                  <div className="space-y-2">
                    <Label>End (s)</Label>
                    <Input type="number" min={0} step="0.01" value={newSound.endTime} onChange={(e) => setNewSound({ ...newSound, endTime: e.target.value === '' ? '' : Number(e.target.value) })} />
                  </div>
                  <div className="space-y-2 md:col-span-4">
                    <Label>Tags (comma separated)</Label>
                    <Input value={newSound.tags} onChange={(e) => setNewSound({ ...newSound, tags: e.target.value })} placeholder="drums, kick, electronic" />
                  </div>
                  <div className="space-y-2 md:col-span-6">
                    <Label>Description</Label>
                    <Textarea rows={2} value={newSound.description} onChange={(e) => setNewSound({ ...newSound, description: e.target.value })} placeholder="Optional description" />
                  </div>
                  <Button type="submit" disabled={createSound.isPending} className="md:col-span-6">
                    {createSound.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Plus className="h-4 w-4 mr-2" />}
                    Add sound
                  </Button>
                </form>
              </CardContent>
            </Card>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {soundsLoading ? (
                <div className="col-span-full flex justify-center p-8"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
              ) : sounds?.map((sound) => (
                <Card key={sound.id} className="bg-white/5 border-white/10 overflow-hidden relative">
                  <div className="absolute top-0 left-0 w-1 h-full" style={{ backgroundColor: sound.color }} />
                  <CardContent className="p-4 flex items-start justify-between gap-2">
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div className="text-3xl">{sound.emoji}</div>
                      <div className="min-w-0 flex-1">
                        <div className="font-medium truncate">{sound.name}</div>
                        {sound.description && (
                          <div className="text-xs text-white/60 mt-0.5 line-clamp-2">{sound.description}</div>
                        )}
                        {sound.tags && sound.tags.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-2">
                            {sound.tags.map((t) => (
                              <span key={t} className="inline-flex items-center text-[10px] bg-white/10 px-1.5 py-0.5 rounded gap-1">
                                <Tag className="h-2.5 w-2.5" /> {t}
                              </span>
                            ))}
                          </div>
                        )}
                        {(sound.startTime || sound.endTime) ? (
                          <div className="text-[10px] text-white/40 mt-1 font-mono">
                            {(sound.startTime ?? 0).toFixed(2)}s → {sound.endTime != null ? `${sound.endTime.toFixed(2)}s` : 'end'}
                          </div>
                        ) : null}
                      </div>
                    </div>
                    <Button variant="ghost" size="icon" className="text-destructive hover:bg-destructive/20 shrink-0" onClick={() => handleDeleteSound(sound.id)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </CardContent>
                </Card>
              ))}
            </div>
          </TabsContent>

          <TabsContent value="connectors" className="space-y-6">
            <Card className="bg-black/40 border-white/10">
              <CardHeader>
                <CardTitle className="text-lg">Add streaming connector</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleCreateConnector} className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
                  <div className="space-y-2">
                    <Label>Name</Label>
                    <Input value={newConnector.name} onChange={(e) => setNewConnector({ ...newConnector, name: e.target.value })} placeholder="Main Icecast Server" required />
                  </div>
                  <div className="space-y-2">
                    <Label>Type</Label>
                    <Select value={newConnector.type} onValueChange={(val: StreamingType) => setNewConnector({ ...newConnector, type: val })}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select type" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="icecast">Icecast</SelectItem>
                        <SelectItem value="rtmp">RTMP</SelectItem>
                        <SelectItem value="hls">HLS</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label>Server URL</Label>
                    <Input value={newConnector.url} onChange={(e) => setNewConnector({ ...newConnector, url: e.target.value })} placeholder="http://stream.example.com:8000" required />
                  </div>
                  <div className="space-y-2">
                    <Label>Mount Point / Stream Key</Label>
                    <Input value={newConnector.mountPoint} onChange={(e) => setNewConnector({ ...newConnector, mountPoint: e.target.value })} placeholder="/live" />
                  </div>
                  <div className="space-y-2 md:col-span-2">
                    <Label>Password (Optional)</Label>
                    <Input type="password" value={newConnector.password} onChange={(e) => setNewConnector({ ...newConnector, password: e.target.value })} placeholder="source password" />
                  </div>
                  <Button type="submit" disabled={createConnector.isPending} className="md:col-span-2">
                    {createConnector.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Plus className="h-4 w-4 mr-2" />}
                    Add Connector
                  </Button>
                </form>
              </CardContent>
            </Card>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {connectorsLoading ? (
                <div className="col-span-full flex justify-center p-8"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
              ) : connectors?.map((conn) => (
                <Card key={conn.id} className="bg-white/5 border-white/10">
                  <CardContent className="p-4 flex items-center justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-medium">{conn.name}</span>
                        <span className="text-[10px] bg-white/10 px-2 py-0.5 rounded uppercase tracking-wider">{conn.type}</span>
                      </div>
                      <div className="text-xs text-white/50 mt-1">{conn.url}{conn.mountPoint}</div>
                    </div>
                    <Button variant="ghost" size="icon" className="text-destructive hover:bg-destructive/20" onClick={() => handleDeleteConnector(conn.id)}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </CardContent>
                </Card>
              ))}
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
