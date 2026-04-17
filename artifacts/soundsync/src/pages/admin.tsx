import { useState } from 'react';
import { 
  useListSounds, 
  useCreateSound, 
  useDeleteSound,
  useListStreamingConnectors,
  useCreateStreamingConnector,
  useDeleteStreamingConnector
} from '@workspace/api-client-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Label } from '@/components/ui/label';
import { Trash2, Loader2, ArrowLeft, Plus } from 'lucide-react';
import { useLocation } from 'wouter';
import { useToast } from '@/hooks/use-toast';
import { useQueryClient } from '@tanstack/react-query';
import { getListSoundsQueryKey, getListStreamingConnectorsQueryKey } from '@workspace/api-client-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

export function Admin() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: sounds, isLoading: soundsLoading } = useListSounds();
  const { data: connectors, isLoading: connectorsLoading } = useListStreamingConnectors();

  const createSound = useCreateSound();
  const deleteSound = useDeleteSound();
  
  const createConnector = useCreateStreamingConnector();
  const deleteConnector = useDeleteStreamingConnector();

  const [newSound, setNewSound] = useState({ name: '', emoji: '🎵', url: '', category: 'drums', color: '#8b5cf6', volume: 1 });
  const [newConnector, setNewConnector] = useState({ name: '', type: 'icecast' as any, url: '', mountPoint: '', password: '' });

  const handleCreateSound = (e: React.FormEvent) => {
    e.preventDefault();
    createSound.mutate({ data: newSound }, {
      onSuccess: () => {
        toast({ title: "Sound added" });
        queryClient.invalidateQueries({ queryKey: getListSoundsQueryKey() });
        setNewSound({ name: '', emoji: '🎵', url: '', category: 'drums', color: '#8b5cf6', volume: 1 });
      }
    });
  };

  const handleDeleteSound = (id: string) => {
    deleteSound.mutate({ soundId: id }, {
      onSuccess: () => {
        toast({ title: "Sound deleted" });
        queryClient.invalidateQueries({ queryKey: getListSoundsQueryKey() });
      }
    });
  };

  const handleCreateConnector = (e: React.FormEvent) => {
    e.preventDefault();
    createConnector.mutate({ data: newConnector }, {
      onSuccess: () => {
        toast({ title: "Connector added" });
        queryClient.invalidateQueries({ queryKey: getListStreamingConnectorsQueryKey() });
        setNewConnector({ name: '', type: 'icecast', url: '', mountPoint: '', password: '' });
      }
    });
  };

  const handleDeleteConnector = (id: string) => {
    deleteConnector.mutate({ connectorId: id }, {
      onSuccess: () => {
        toast({ title: "Connector deleted" });
        queryClient.invalidateQueries({ queryKey: getListStreamingConnectorsQueryKey() });
      }
    });
  };

  return (
    <div className="min-h-[100dvh] bg-background p-4 md:p-8">
      <div className="max-w-6xl mx-auto space-y-8">
        <div className="flex items-center gap-4 border-b border-white/10 pb-4">
          <Button variant="ghost" size="icon" onClick={() => window.history.back()}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Sound Library & Settings</h1>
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
                <CardTitle className="text-lg">Add New Sound</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleCreateSound} className="grid grid-cols-1 md:grid-cols-6 gap-4 items-end">
                  <div className="space-y-2 md:col-span-2">
                    <Label>Name</Label>
                    <Input value={newSound.name} onChange={e => setNewSound({...newSound, name: e.target.value})} placeholder="e.g. Kick Drum" required />
                  </div>
                  <div className="space-y-2">
                    <Label>Emoji</Label>
                    <Input value={newSound.emoji} onChange={e => setNewSound({...newSound, emoji: e.target.value})} placeholder="🥁" required />
                  </div>
                  <div className="space-y-2 md:col-span-2">
                    <Label>Audio URL</Label>
                    <Input value={newSound.url} onChange={e => setNewSound({...newSound, url: e.target.value})} placeholder="https://..." required />
                  </div>
                  <div className="space-y-2">
                    <Label>Color</Label>
                    <Input type="color" value={newSound.color} onChange={e => setNewSound({...newSound, color: e.target.value})} className="h-10 w-full p-1" />
                  </div>
                  <Button type="submit" disabled={createSound.isPending} className="md:col-span-6">
                    {createSound.isPending ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Plus className="h-4 w-4 mr-2" />}
                    Add Sound
                  </Button>
                </form>
              </CardContent>
            </Card>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {soundsLoading ? (
                <div className="col-span-full flex justify-center p-8"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>
              ) : sounds?.map(sound => (
                <Card key={sound.id} className="bg-white/5 border-white/10 overflow-hidden relative">
                  <div className="absolute top-0 left-0 w-1 h-full" style={{ backgroundColor: sound.color }} />
                  <CardContent className="p-4 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="text-3xl">{sound.emoji}</div>
                      <div>
                        <div className="font-medium">{sound.name}</div>
                        <div className="text-xs text-white/50 truncate max-w-[150px]">{sound.url}</div>
                      </div>
                    </div>
                    <Button variant="ghost" size="icon" className="text-destructive hover:bg-destructive/20" onClick={() => handleDeleteSound(sound.id)}>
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
                <CardTitle className="text-lg">Add Streaming Connector</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleCreateConnector} className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
                  <div className="space-y-2">
                    <Label>Name</Label>
                    <Input value={newConnector.name} onChange={e => setNewConnector({...newConnector, name: e.target.value})} placeholder="Main Icecast Server" required />
                  </div>
                  <div className="space-y-2">
                    <Label>Type</Label>
                    <Select value={newConnector.type} onValueChange={(val: any) => setNewConnector({...newConnector, type: val})}>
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
                    <Input value={newConnector.url} onChange={e => setNewConnector({...newConnector, url: e.target.value})} placeholder="http://stream.example.com:8000" required />
                  </div>
                  <div className="space-y-2">
                    <Label>Mount Point / Stream Key</Label>
                    <Input value={newConnector.mountPoint} onChange={e => setNewConnector({...newConnector, mountPoint: e.target.value})} placeholder="/live" />
                  </div>
                  <div className="space-y-2 md:col-span-2">
                    <Label>Password (Optional)</Label>
                    <Input type="password" value={newConnector.password} onChange={e => setNewConnector({...newConnector, password: e.target.value})} placeholder="source password" />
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
              ) : connectors?.map(conn => (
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