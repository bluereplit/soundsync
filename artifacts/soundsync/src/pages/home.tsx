import { useState } from 'react';
import { useLocation } from 'wouter';
import { useCreateSession, useJoinSession } from '@workspace/api-client-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Loader2, Music2, Radio } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

export function Home() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  
  const [joinCode, setJoinCode] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [sessionName, setSessionName] = useState('');

  const createSession = useCreateSession();
  const joinSession = useJoinSession();

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionName || !displayName) return;

    try {
      const session = await createSession.mutateAsync({
        data: { name: sessionName, hostName: displayName }
      });
      setLocation(`/dashboard/${session.id}`);
    } catch (err) {
      toast({
        title: "Failed to create session",
        description: "Please try again",
        variant: "destructive"
      });
    }
  };

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode || !displayName) return;

    try {
      // In a real app we'd resolve joinCode to sessionId first, but for this mock let's assume joinCode is the sessionId
      const res = await joinSession.mutateAsync({
        sessionId: joinCode,
        data: { displayName, role: "listener" }
      });
      // Store participant info in localStorage for the session page
      localStorage.setItem(`participant_${res.session.id}`, JSON.stringify(res.participant));
      setLocation(`/session/${res.session.id}`);
    } catch (err) {
      toast({
        title: "Failed to join session",
        description: "Invalid code or session is full",
        variant: "destructive"
      });
    }
  };

  return (
    <div className="min-h-[100dvh] flex flex-col items-center justify-center p-4 bg-background relative overflow-hidden">
      {/* Background decoration */}
      <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-primary/20 rounded-full blur-[128px]" />
        <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-accent/20 rounded-full blur-[128px]" />
      </div>

      <div className="w-full max-w-md z-10 space-y-8">
        <div className="text-center space-y-2">
          <div className="flex justify-center mb-4">
            <div className="p-4 bg-white/5 rounded-2xl border border-white/10 glow-primary">
              <Music2 className="w-12 h-12 text-primary" />
            </div>
          </div>
          <h1 className="text-4xl font-bold tracking-tight text-white">SoundSync</h1>
          <p className="text-white/60">A communal instrument. Make noise together.</p>
        </div>

        <Tabs defaultValue="join" className="w-full">
          <TabsList className="grid w-full grid-cols-2 mb-4 bg-white/5">
            <TabsTrigger value="join">Join Session</TabsTrigger>
            <TabsTrigger value="host">Host Session</TabsTrigger>
          </TabsList>
          
          <TabsContent value="join">
            <Card className="bg-black/40 backdrop-blur-xl border-white/10">
              <CardHeader>
                <CardTitle>Join the crowd</CardTitle>
                <CardDescription>Enter a code to join an active session.</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleJoin} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="displayName">Your Name</Label>
                    <Input 
                      id="displayName" 
                      placeholder="e.g. Alex" 
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="bg-black/50"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="joinCode">Session Code</Label>
                    <Input 
                      id="joinCode" 
                      placeholder="e.g. 123456" 
                      value={joinCode}
                      onChange={(e) => setJoinCode(e.target.value)}
                      className="bg-black/50 uppercase font-mono tracking-widest"
                    />
                  </div>
                  <Button 
                    type="submit" 
                    className="w-full font-bold tracking-wider" 
                    disabled={!joinCode || !displayName || joinSession.isPending}
                  >
                    {joinSession.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Radio className="w-4 h-4 mr-2" />}
                    CONNECT
                  </Button>
                </form>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="host">
            <Card className="bg-black/40 backdrop-blur-xl border-white/10">
              <CardHeader>
                <CardTitle>Start a session</CardTitle>
                <CardDescription>Create a new room for people to join.</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleCreate} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="hostName">Your Name</Label>
                    <Input 
                      id="hostName" 
                      placeholder="e.g. DJ Shadow" 
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="bg-black/50"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="sessionName">Session Name</Label>
                    <Input 
                      id="sessionName" 
                      placeholder="e.g. Friday Night Live" 
                      value={sessionName}
                      onChange={(e) => setSessionName(e.target.value)}
                      className="bg-black/50"
                    />
                  </div>
                  <Button 
                    type="submit" 
                    variant="secondary"
                    className="w-full font-bold tracking-wider" 
                    disabled={!sessionName || !displayName || createSession.isPending}
                  >
                    {createSession.isPending ? <Loader2 className="w-4 h-4 animate-spin mr-2" /> : <Music2 className="w-4 h-4 mr-2" />}
                    CREATE
                  </Button>
                </form>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}