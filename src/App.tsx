/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  MessageSquare,
  Sparkles,
  Settings as SettingsIcon,
  History as HistoryIcon,
  Send,
  Trash2,
  Plus,
  RefreshCw,
  Smartphone,
  Maximize2,
  ChevronRight,
  User,
  Bot,
  Power,
  Info,
  ShieldAlert,
  HelpCircle,
  Sliders,
  Phone,
  Mail,
  Clock,
  Compass,
  ExternalLink,
  Lock,
  CheckCircle2,
  AlertCircle,
  Globe,
  Bell,
  MapPin,
  AppWindow,
  Moon,
  Code,
  Radio
} from 'lucide-react';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  action?: {
    type: 'call' | 'message' | 'alarm' | 'app' | 'reminder';
    payload: any;
  };
}

interface ChatSession {
  id: string;
  title: string;
  messages: Message[];
  updatedAt: string;
}

interface Settings {
  assistantName: string;
  language: string;
  personality: string;
  voiceSpeed: number;
  voicePitch: number;
  autoSpeak: boolean;
  wakeWordEnabled: boolean;
  continuousMode: boolean;
  phoneFrame: boolean;
  selectedVoiceURI: string;
  permissions: {
    microphone: boolean;
    contacts: boolean;
    phoneCalls: boolean;
    location: boolean;
    notifications: boolean;
  };
}

export default function App() {
  const [activeTab, setActiveTab] = useState<'voice' | 'chat' | 'history' | 'kotlin-source' | 'assistant-info' | 'settings'>('voice');
  const [assistantState, setAssistantState] = useState<'idle' | 'listening' | 'thinking' | 'speaking'>('idle');
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  
  const [pendingAction, setPendingAction] = useState<{
    type: 'call' | 'message' | 'alarm' | 'app' | 'reminder';
    title: string;
    details: string;
    payload: any;
  } | null>(null);

  const [sessions, setSessions] = useState<ChatSession[]>(() => {
    const saved = localStorage.getItem('sheru_ai_native_sessions_v5');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { /* ignore */ }
    }
    return [{
      id: 'session-1',
      title: 'Sheru AI Assistant',
      messages: [
        {
          id: 'm-1',
          role: 'assistant',
          text: "Namaste! I am SHERU AI, your continuous voice assistant. Tap the microphone to start a continuous conversation in English or Telugu (నమస్కారం).",
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ],
      updatedAt: new Date().toISOString()
    }];
  });

  const [currentSessionId, setCurrentSessionId] = useState<string>(() => sessions[0]?.id || 'session-1');
  const [inputText, setInputText] = useState('');
  const [transcript, setTranscript] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [audioLevel, setAudioLevel] = useState<number>(0);

  const [settings, setSettings] = useState<Settings>(() => {
    const saved = localStorage.getItem('sheru_ai_native_settings_v5');
    if (saved) {
      try { return JSON.parse(saved); } catch (e) { /* ignore */ }
    }
    return {
      assistantName: 'Sheru AI',
      language: 'Multilingual (English, Telugu, Hindi)',
      personality: 'Warm, conversational Indian English assistant with clear Telugu pronunciation.',
      voiceSpeed: 0.92,
      voicePitch: 1.0,
      autoSpeak: true,
      wakeWordEnabled: true,
      continuousMode: true, // Default to continuous conversation mode
      phoneFrame: true,
      selectedVoiceURI: '',
      permissions: {
        microphone: true,
        contacts: true,
        phoneCalls: true,
        location: true,
        notifications: true
      }
    };
  });

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const synthRef = useRef<SpeechSynthesis | null>(null);
  const silenceTimerRef = useRef<any>(null);
  const speechDetectedRef = useRef<boolean>(false);
  const isListeningRef = useRef<boolean>(false);

  // Keep ref in sync with state for callbacks
  useEffect(() => {
    isListeningRef.current = assistantState === 'listening';
  }, [assistantState]);

  useEffect(() => {
    localStorage.setItem('sheru_ai_native_sessions_v5', JSON.stringify(sessions));
  }, [sessions]);

  useEffect(() => {
    localStorage.setItem('sheru_ai_native_settings_v5', JSON.stringify(settings));
  }, [settings]);

  const currentSession = sessions.find(s => s.id === currentSessionId) || sessions[0];
  const messages = currentSession?.messages || [];

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, assistantState]);

  useEffect(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      synthRef.current = window.speechSynthesis;
      const updateVoices = () => {
        const voices = synthRef.current?.getVoices() || [];
        setAvailableVoices(voices);
        if (!settings.selectedVoiceURI && voices.length > 0) {
          const preferred = voices.find(v => v.lang.includes('en-IN') || v.name.includes('India') || v.name.includes('Natural') || v.name.includes('Google'));
          if (preferred) {
            setSettings(prev => ({ ...prev, selectedVoiceURI: preferred.voiceURI }));
          } else {
            setSettings(prev => ({ ...prev, selectedVoiceURI: voices[0].voiceURI }));
          }
        }
      };
      updateVoices();
      synthRef.current.onvoiceschanged = updateVoices;
    }
  }, []);

  const speakText = (text: string) => {
    if (!synthRef.current || !settings.autoSpeak) return;
    try {
      synthRef.current.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = settings.voiceSpeed;
      utterance.pitch = settings.voicePitch;

      if (settings.selectedVoiceURI && availableVoices.length > 0) {
        const selected = availableVoices.find(v => v.voiceURI === settings.selectedVoiceURI);
        if (selected) {
          utterance.voice = selected;
        }
      }

      if (/[\u0C00-\u0C7F]/.test(text)) {
        utterance.lang = 'te-IN';
      } else if (/[\u0900-\u097F]/.test(text)) {
        utterance.lang = 'hi-IN';
      } else {
        utterance.lang = 'en-IN';
      }
      
      utterance.onstart = () => setAssistantState('speaking');
      utterance.onend = () => {
        setAssistantState('idle');
        // If continuous mode is active, automatically resume listening for next turn!
        if (settings.continuousMode) {
          setTimeout(() => {
            startListening();
          }, 400);
        }
      };
      utterance.onerror = () => {
        setAssistantState('idle');
        if (settings.continuousMode) {
          setTimeout(() => {
            startListening();
          }, 400);
        }
      };

      synthRef.current.speak(utterance);
    } catch (e) {
      console.warn('Speech synthesis error:', e);
      setAssistantState('idle');
    }
  };

  const stopSpeaking = () => {
    if (synthRef.current) {
      try {
        synthRef.current.cancel();
      } catch (e) { /* ignore */ }
      setAssistantState('idle');
    }
  };

  const startListening = async () => {
    if (!settings.permissions.microphone) {
      setErrorMsg('Microphone permission is disabled in Sheru Settings.');
      return;
    }

    if (assistantState === 'speaking' || assistantState === 'thinking') return;

    setErrorMsg(null);
    setTranscript('Listening... Speak naturally in English or Telugu.');
    audioChunksRef.current = [];
    speechDetectedRef.current = false;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true }).catch((err) => {
        if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
          throw new Error('Microphone permission denied.');
        } else if (err.name === 'NotFoundError') {
          throw new Error('No microphone found.');
        } else {
          throw new Error(`Microphone error: ${err.message}`);
        }
      });

      try {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioCtx) {
          const audioCtx = new AudioCtx();
          audioContextRef.current = audioCtx;
          const source = audioCtx.createMediaStreamSource(stream);
          const analyser = audioCtx.createAnalyser();
          analyser.fftSize = 256;
          source.connect(analyser);
          analyserRef.current = analyser;

          const dataArray = new Uint8Array(analyser.frequencyBinCount);
          const updateLevel = () => {
            if (analyserRef.current && isListeningRef.current) {
              analyserRef.current.getByteFrequencyData(dataArray);
              let sum = 0;
              for (let i = 0; i < dataArray.length; i++) {
                sum += dataArray[i];
              }
              const avg = sum / dataArray.length;
              const normalizedLevel = avg / 128;
              setAudioLevel(normalizedLevel);

              // Automatic Silence Detection for continuous conversation
              if (normalizedLevel > 0.08) {
                speechDetectedRef.current = true;
                if (silenceTimerRef.current) {
                  clearTimeout(silenceTimerRef.current);
                  silenceTimerRef.current = null;
                }
              } else if (speechDetectedRef.current && !silenceTimerRef.current) {
                // User finished speaking, wait 1.4s of silence before auto-stopping
                silenceTimerRef.current = setTimeout(() => {
                  if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
                    mediaRecorderRef.current.stop();
                  }
                  silenceTimerRef.current = null;
                }, 1400);
              }

              animationFrameRef.current = requestAnimationFrame(updateLevel);
            }
          };
          updateLevel();
        }
      } catch (e) {
        console.warn('Audio analyser warning:', e);
      }

      const mediaRecorder = new MediaRecorder(stream, { mimeType: 'audio/webm' });
      mediaRecorderRef.current = mediaRecorder;

      mediaRecorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        stream.getTracks().forEach(track => track.stop());
        if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
        if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
          audioContextRef.current.close();
        }
        setAudioLevel(0);
        if (silenceTimerRef.current) {
          clearTimeout(silenceTimerRef.current);
          silenceTimerRef.current = null;
        }

        const audioBlob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        if (audioBlob.size < 100) {
          setAssistantState('idle');
          if (settings.continuousMode) {
            setTimeout(() => startListening(), 500);
          }
          return;
        }

        await processAudioRecording(audioBlob);
      };

      mediaRecorder.start();
      setAssistantState('listening');

    } catch (err: any) {
      console.error('Mic error:', err);
      setErrorMsg(err.message || 'Failed to start microphone.');
      setAssistantState('idle');
    }
  };

  const stopListening = () => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
    } else {
      setAssistantState('idle');
    }
  };

  const toggleListening = () => {
    if (assistantState === 'listening') {
      stopListening();
    } else {
      startListening();
    }
  };

  const processAudioRecording = async (audioBlob: Blob) => {
    setAssistantState('thinking');
    setTranscript('Sheru is processing voice...');
    setErrorMsg(null);

    try {
      const reader = new FileReader();
      reader.readAsDataURL(audioBlob);
      reader.onloadend = async () => {
        const base64Data = (reader.result as string)?.split(',')[1];
        if (!base64Data) throw new Error('Audio encoding failed.');

        const userMsg: Message = {
          id: 'msg-' + Date.now(),
          role: 'user',
          text: '🎤 [Voice Message]',
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        };

        const updatedMessages = [...messages, userMsg];
        setSessions(prev => prev.map(s => s.id === currentSessionId ? {
          ...s,
          title: 'Continuous Voice Chat',
          messages: updatedMessages,
          updatedAt: new Date().toISOString()
        } : s));

        const res = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            audioBase64: base64Data,
            mimeType: audioBlob.type || 'audio/webm',
            systemInstruction: `You are ${settings.assistantName}, a warm, friendly Indian personal assistant with a natural human-like voice and Indian English accent. You understand and reply in English, Hindi, or Telugu (తెలుగు) naturally with correct pronunciation. When the user asks to make a phone call, send a message, set an alarm, open an app, or create a reminder, reply warmly and include a clear action tag if applicable (e.g. [ACTION:CALL:Mom], [ACTION:MESSAGE:John:Hello], [ACTION:ALARM:7:00 AM], [ACTION:APP:WhatsApp]). Always sound like a helpful personal assistant, not a machine.`
          })
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'AI generation failed');

        const replyText = data.text || "I processed your request.";
        
        let actionObj = undefined;
        let cleanText = replyText;

        if (replyText.includes('[ACTION:CALL:')) {
          const match = replyText.match(/\[ACTION:CALL:(.*?)\]/);
          if (match) {
            const target = match[1];
            actionObj = { type: 'call' as const, payload: { target } };
            setPendingAction({
              type: 'call',
              title: 'Initiate Phone Call',
              details: `Sheru is about to call ${target}. Do you want to proceed?`,
              payload: { target }
            });
          }
        } else if (replyText.includes('[ACTION:MESSAGE:')) {
          const match = replyText.match(/\[ACTION:MESSAGE:(.*?):(.*?)\]/);
          if (match) {
            const recipient = match[1];
            const messageBody = match[2];
            actionObj = { type: 'message' as const, payload: { recipient, messageBody } };
            setPendingAction({
              type: 'message',
              title: 'Send Message (Android SMS)',
              details: `Send message to ${recipient}: "${messageBody}"?`,
              payload: { recipient, messageBody }
            });
          }
        } else if (replyText.includes('[ACTION:ALARM:')) {
          const match = replyText.match(/\[ACTION:ALARM:(.*?)\]/);
          if (match) {
            const time = match[1];
            actionObj = { type: 'alarm' as const, payload: { time } };
            setPendingAction({
              type: 'alarm',
              title: 'Set Android Alarm',
              details: `Set alarm for ${time}?`,
              payload: { time }
            });
          }
        } else if (replyText.includes('[ACTION:APP:')) {
          const match = replyText.match(/\[ACTION:APP:(.*?)\]/);
          if (match) {
            const appName = match[1];
            actionObj = { type: 'app' as const, payload: { appName } };
            setPendingAction({
              type: 'app',
              title: 'Open Installed App',
              details: `Open ${appName} on your Android device?`,
              payload: { appName }
            });
          }
        }

        cleanText = cleanText.replace(/\[ACTION:.*?\]/g, '').trim();

        const assistantMsg: Message = {
          id: 'msg-' + (Date.now() + 1),
          role: 'assistant',
          text: cleanText,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
          action: actionObj
        };

        setSessions(prev => prev.map(s => s.id === currentSessionId ? {
          ...s,
          messages: [...s.messages, assistantMsg],
          updatedAt: new Date().toISOString()
        } : s));

        setTranscript('');
        speakText(cleanText);
      };
    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || 'Error processing audio.');
      setAssistantState('idle');
      setTranscript('');
    }
  };

  const handleSendMessage = async (textToSend?: string) => {
    const text = textToSend || inputText;
    if (!text.trim()) return;

    const userMsg: Message = {
      id: 'msg-' + Date.now(),
      role: 'user',
      text: text.trim(),
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };

    const updatedMessages = [...messages, userMsg];
    const sessionTitle = messages.length <= 1 ? (text.slice(0, 30) + (text.length > 30 ? '...' : '')) : currentSession.title;

    setSessions(prev => prev.map(s => s.id === currentSessionId ? {
      ...s,
      title: sessionTitle,
      messages: updatedMessages,
      updatedAt: new Date().toISOString()
    } : s));

    setInputText('');
    setTranscript('');
    setAssistantState('thinking');
    setErrorMsg(null);

    const lower = text.toLowerCase();
    let simulatedAction = undefined;

    if (lower.includes('call ')) {
      const target = text.replace(/call/gi, '').trim();
      simulatedAction = { type: 'call' as const, payload: { target } };
      setPendingAction({
        type: 'call',
        title: 'Initiate Phone Call',
        details: `Sheru is about to call ${target}. Proceed with Android Intent?`,
        payload: { target }
      });
    } else if (lower.includes('alarm') || lower.includes('wake me')) {
      simulatedAction = { type: 'alarm' as const, payload: { time: '07:00 AM' } };
      setPendingAction({
        type: 'alarm',
        title: 'Set Android Alarm',
        details: `Set Android alarm for 7:00 AM?`,
        payload: { time: '07:00 AM' }
      });
    } else if (lower.includes('open ')) {
      const appName = text.replace(/open/gi, '').trim();
      simulatedAction = { type: 'app' as const, payload: { appName } };
      setPendingAction({
        type: 'app',
        title: 'Open App',
        details: `Open ${appName} on your device?`,
        payload: { appName }
      });
    }

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: updatedMessages.map(m => ({ role: m.role, text: m.text })),
          systemInstruction: `You are ${settings.assistantName}, a warm, friendly Indian personal assistant with a natural human-like voice and Indian English accent. You understand and reply in English, Hindi, or Telugu (తెలుగు) naturally with correct pronunciation.`
        })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'AI generation failed');

      const aiReplyText = data.text || "I'm here to assist you.";
      const assistantMsg: Message = {
        id: 'msg-' + (Date.now() + 1),
        role: 'assistant',
        text: aiReplyText,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        action: simulatedAction
      };

      setSessions(prev => prev.map(s => s.id === currentSessionId ? {
        ...s,
        messages: [...s.messages, assistantMsg],
        updatedAt: new Date().toISOString()
      } : s));

      speakText(aiReplyText);

    } catch (err: any) {
      console.error(err);
      setErrorMsg(err.message || 'Network error.');
      setAssistantState('idle');
    }
  };

  const executeConfirmedAction = () => {
    if (!pendingAction) return;
    const { type, payload } = pendingAction;

    if (type === 'call') {
      window.location.href = `tel:${payload.target}`;
    } else if (type === 'message') {
      window.location.href = `sms:?body=${encodeURIComponent(payload.messageBody)}`;
    } else if (type === 'alarm') {
      alert(`[Android Alarm Manager] Alarm successfully set for ${payload.time}!`);
    } else if (type === 'app') {
      alert(`[Android PackageManager] Launching package intent for ${payload.appName}...`);
    }

    setPendingAction(null);
  };

  const createNewSession = () => {
    const newSession: ChatSession = {
      id: 'session-' + Date.now(),
      title: 'New Conversation',
      messages: [
        {
          id: 'm-' + Date.now(),
          role: 'assistant',
          text: `Namaste! I am ${settings.assistantName}, ready for continuous conversation in English or Telugu (తెలుగు).`,
          timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ],
      updatedAt: new Date().toISOString()
    };
    setSessions([newSession, ...sessions]);
    setCurrentSessionId(newSession.id);
  };

  const deleteSession = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (sessions.length <= 1) createNewSession();
    const filtered = sessions.filter(s => s.id !== id);
    setSessions(filtered);
    if (currentSessionId === id && filtered.length > 0) {
      setCurrentSessionId(filtered[0].id);
    }
  };

  const renderContent = () => {
    switch (activeTab) {
      case 'voice':
        return (
          <div className="flex flex-col h-full bg-gradient-to-b from-slate-950 via-purple-950/25 to-slate-950 text-white relative overflow-hidden">
            {/* Top Bar */}
            <div className="flex items-center justify-between px-6 py-4 z-10">
              <div className="flex items-center space-x-2">
                <div className={`w-3 h-3 rounded-full ${settings.continuousMode ? 'bg-cyan-400 animate-ping' : 'bg-purple-500'}`} />
                <span className="font-semibold tracking-wider text-xs bg-gradient-to-r from-purple-400 to-cyan-400 bg-clip-text text-transparent uppercase">
                  {settings.assistantName} • {settings.continuousMode ? 'Continuous Mode' : 'Tap Mode'}
                </span>
              </div>
              <div className="flex items-center space-x-1">
                <button
                  onClick={() => setActiveTab('kotlin-source')}
                  className="p-2 rounded-full bg-white/5 hover:bg-white/15 text-cyan-300 transition"
                  title="Native Android Kotlin Source"
                >
                  <Code className="w-5 h-5" />
                </button>
                <button
                  onClick={() => setActiveTab('assistant-info')}
                  className="p-2 rounded-full bg-white/5 hover:bg-white/10 text-purple-300 transition"
                  title="Android Assistant Architecture"
                >
                  <Info className="w-5 h-5" />
                </button>
                <button
                  onClick={() => setActiveTab('history')}
                  className="p-2 rounded-full bg-white/5 hover:bg-white/10 text-purple-300 transition"
                  title="History"
                >
                  <HistoryIcon className="w-5 h-5" />
                </button>
                <button
                  onClick={() => setActiveTab('settings')}
                  className="p-2 rounded-full bg-white/5 hover:bg-white/10 text-purple-300 transition"
                  title="Settings"
                >
                  <SettingsIcon className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Main Interactive Voice Orb Area */}
            <div className="flex-1 flex flex-col items-center justify-center px-6 text-center relative z-10 my-auto">
              <div className="mb-6 h-8">
                {assistantState === 'listening' && (
                  <span className="inline-flex items-center px-4 py-1.5 rounded-full text-xs font-medium bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 animate-pulse">
                    <Radio className="w-3.5 h-3.5 mr-1.5 animate-bounce" /> Listening continuously (Speak & pause)...
                  </span>
                )}
                {assistantState === 'thinking' && (
                  <span className="inline-flex items-center px-4 py-1.5 rounded-full text-xs font-medium bg-blue-500/20 text-blue-300 border border-blue-500/30 animate-pulse">
                    <Sparkles className="w-3.5 h-3.5 mr-1.5 animate-spin" /> Sheru is thinking...
                  </span>
                )}
                {assistantState === 'speaking' && (
                  <span className="inline-flex items-center px-4 py-1.5 rounded-full text-xs font-medium bg-purple-500/20 text-purple-300 border border-purple-500/30 animate-pulse">
                    <Volume2 className="w-3.5 h-3.5 mr-1.5 animate-pulse" /> Speaking answer...
                  </span>
                )}
                {assistantState === 'idle' && (
                  <span className="text-xs text-slate-400 font-light flex items-center justify-center space-x-1">
                    <Globe className="w-3 h-3 mr-1 text-purple-400" /> Tap mic to start continuous chat in English or తెలుగు
                  </span>
                )}
              </div>

              {/* Glowing Orb / Mic Button with Audio Level Reaction */}
              <div className="relative flex items-center justify-center my-6">
                <div 
                  className="absolute rounded-full bg-cyan-600/30 blur-2xl transition-all duration-300"
                  style={{
                    width: `${Math.min(260, 160 + audioLevel * 90)}px`,
                    height: `${Math.min(260, 160 + audioLevel * 90)}px`,
                    transform: assistantState === 'listening' ? 'scale(1.25)' : 'scale(1)'
                  }}
                />
                <div className={`absolute w-44 h-44 rounded-full bg-blue-600/20 blur-xl transition-all duration-700 ${assistantState !== 'idle' ? 'animate-spin' : ''}`} />

                {(assistantState === 'listening' || assistantState === 'speaking') && (
                  <>
                    <div 
                      className="absolute rounded-full border border-cyan-400/50 animate-ping"
                      style={{
                        width: `${Math.max(150, 150 + audioLevel * 70)}px`,
                        height: `${Math.max(150, 150 + audioLevel * 70)}px`
                      }}
                    />
                    <div className="absolute w-52 h-52 rounded-full border border-blue-400/30 animate-pulse" />
                  </>
                )}

                <button
                  onClick={toggleListening}
                  className={`relative z-20 w-32 h-32 rounded-full flex items-center justify-center shadow-2xl transition-all duration-300 transform active:scale-95 ${
                    assistantState === 'listening'
                      ? 'bg-gradient-to-tr from-cyan-600 to-blue-600 shadow-cyan-500/50 ring-4 ring-cyan-400/50 animate-pulse'
                      : assistantState === 'speaking'
                      ? 'bg-gradient-to-tr from-purple-600 to-pink-600 shadow-purple-500/50 ring-4 ring-pink-400/50'
                      : 'bg-gradient-to-tr from-cyan-600 via-indigo-600 to-purple-600 shadow-cyan-500/40 hover:scale-105'
                  }`}
                >
                  {assistantState === 'listening' ? (
                    <MicOff className="w-12 h-12 text-white animate-pulse" />
                  ) : assistantState === 'speaking' ? (
                    <Volume2 className="w-12 h-12 text-white animate-pulse" />
                  ) : (
                    <Mic className="w-12 h-12 text-white" />
                  )}
                </button>
              </div>

              {/* Stop Listening Button when active */}
              {assistantState === 'listening' && (
                <button
                  onClick={stopListening}
                  className="mt-2 px-5 py-2 rounded-full bg-red-500/20 border border-red-500/40 text-red-300 text-xs font-semibold hover:bg-red-500/30 transition shadow-lg animate-pulse"
                >
                  Stop Listening
                </button>
              )}

              {/* Multilingual quick hints */}
              <div className="flex justify-center space-x-2 my-2 text-[11px] text-cyan-300">
                <span className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10">Continuous Mode</span>
                <span className="px-2.5 py-1 rounded-full bg-white/5 border border-white/10">తెలుగు (Telugu)</span>
              </div>

              {/* Live Transcript / Last Assistant Quote */}
              <div className="w-full max-w-sm mt-3 min-h-[90px] px-4 py-3 rounded-2xl bg-white/5 backdrop-blur-md border border-white/10 flex flex-col justify-center">
                {transcript ? (
                  <p className="text-sm text-cyan-200 italic">{transcript}</p>
                ) : messages.length > 0 ? (
                  <p className="text-sm text-slate-200 line-clamp-3">
                    {messages[messages.length - 1].role === 'assistant' ? messages[messages.length - 1].text : "Tap mic to start continuous voice chat..."}
                  </p>
                ) : (
                  <p className="text-sm text-slate-400">Speak naturally; Sheru listens continuously.</p>
                )}
              </div>

              {errorMsg && (
                <div className="mt-3 px-4 py-3 rounded-xl bg-red-500/20 border border-red-500/30 text-red-200 text-xs flex items-start text-left max-w-sm">
                  <ShieldAlert className="w-4 h-4 mr-2 flex-shrink-0 mt-0.5 text-red-400" />
                  <span>{errorMsg}</span>
                </div>
              )}
            </div>

            {/* Bottom Controls / Text Bar */}
            <div className="p-4 bg-slate-950/80 backdrop-blur-lg border-t border-white/10 flex items-center space-x-3 z-10">
              <button
                onClick={() => setActiveTab('chat')}
                className="p-3 rounded-2xl bg-white/5 hover:bg-white/10 text-purple-300 transition flex items-center space-x-2 text-sm font-medium"
                title="Switch to Chat"
              >
                <MessageSquare className="w-5 h-5 text-purple-400" />
                <span className="hidden sm:inline">Chat</span>
              </button>

              <div className="flex-1 relative">
                <input
                  type="text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
                  placeholder="Type to Sheru..."
                  className="w-full bg-slate-900 border border-white/10 rounded-2xl px-4 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-purple-500 transition"
                />
              </div>

              <button
                onClick={() => handleSendMessage()}
                disabled={!inputText.trim()}
                className={`p-3 rounded-2xl bg-gradient-to-r from-purple-600 to-blue-600 text-white shadow-lg transition ${!inputText.trim() ? 'opacity-50 cursor-not-allowed' : 'hover:opacity-90 active:scale-95'}`}
              >
                <Send className="w-5 h-5" />
              </button>
            </div>
          </div>
        );

      case 'kotlin-source':
        return (
          <div className="flex flex-col h-full bg-slate-950 text-white p-6 overflow-y-auto">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center space-x-3">
                <button
                  onClick={() => setActiveTab('voice')}
                  className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-purple-300 transition"
                >
                  <ChevronRight className="w-5 h-5 rotate-180" />
                </button>
                <h2 className="text-base font-bold bg-gradient-to-r from-cyan-400 to-purple-400 bg-clip-text text-transparent">
                  Native Android Kotlin Source Blueprint
                </h2>
              </div>
            </div>

            <div className="space-y-6 pb-6 text-xs font-mono text-slate-300">
              <div className="bg-slate-900 border border-white/10 rounded-2xl p-4 space-y-2">
                <div className="flex justify-between text-cyan-400 font-bold">
                  <span>1. AndroidManifest.xml</span>
                  <span className="text-[10px] text-slate-400 font-sans">VoiceInteractionService Declaration</span>
                </div>
                <pre className="overflow-x-auto text-[11px] p-2 bg-slate-950 rounded-xl text-purple-300">
{`<service
    android:name=".SheruVoiceInteractionService"
    android:permission="android.permission.BIND_VOICE_INTERACTION"
    android:exported="true">
    <intent-filter>
        <action android:name="android.service.voice.VoiceInteractionService" />
    </intent-filter>
    <meta-data
        android:name="android.voice_interaction"
        android:resource="@xml/voice_interaction_service" />
</service>`}
                </pre>
              </div>

              <div className="bg-slate-900 border border-white/10 rounded-2xl p-4 space-y-2">
                <div className="flex justify-between text-cyan-400 font-bold">
                  <span>2. SheruVoiceInteractionService.kt</span>
                  <span className="text-[10px] text-slate-400 font-sans">Continuous Voice Session & Silence Detection</span>
                </div>
                <pre className="overflow-x-auto text-[11px] p-2 bg-slate-950 rounded-xl text-purple-300">
{`class SheruVoiceInteractionSession : VoiceInteractionSession() {
    override fun onShow(args: Bundle?, showFlags: Int) {
        super.onShow(args, showFlags)
        startContinuousVoiceLoop()
    }
}`}
                </pre>
              </div>
            </div>
          </div>
        );

      case 'chat':
        return (
          <div className="flex flex-col h-full bg-slate-950 text-white">
            <div className="flex items-center justify-between px-4 py-3 bg-slate-900/80 border-b border-white/10">
              <div className="flex items-center space-x-3">
                <button
                  onClick={() => setActiveTab('voice')}
                  className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-purple-300 transition text-sm flex items-center"
                >
                  <ChevronRight className="w-5 h-5 rotate-180 mr-1" /> Voice Orb
                </button>
                <h2 className="font-bold text-sm tracking-wide bg-gradient-to-r from-purple-400 to-blue-400 bg-clip-text text-transparent">
                  {currentSession.title}
                </h2>
              </div>
              <button
                onClick={createNewSession}
                className="p-2 rounded-xl bg-purple-600/20 text-purple-300 hover:bg-purple-600/30 transition text-xs flex items-center font-medium"
              >
                <Plus className="w-4 h-4 mr-1" /> New
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div className={`flex items-start max-w-[85%] space-x-2 ${msg.role === 'user' ? 'flex-row-reverse space-x-reverse' : ''}`}>
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${msg.role === 'user' ? 'bg-purple-600 text-white' : 'bg-blue-600/30 text-blue-300 border border-blue-500/30'}`}>
                      {msg.role === 'user' ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
                    </div>
                    <div>
                      <div className={`p-3.5 rounded-2xl text-sm leading-relaxed ${
                        msg.role === 'user'
                          ? 'bg-purple-600 text-white rounded-tr-none shadow-md shadow-purple-900/30'
                          : 'bg-slate-900 text-slate-200 border border-white/10 rounded-tl-none shadow-md'
                      }`}>
                        {msg.text}
                        {msg.action && (
                          <div className="mt-3 p-2.5 rounded-xl bg-purple-950/60 border border-purple-500/30 flex items-center justify-between text-xs">
                            <span className="flex items-center text-purple-300 font-medium">
                              {msg.action.type === 'call' && <Phone className="w-3.5 h-3.5 mr-1.5" />}
                              {msg.action.type === 'message' && <Mail className="w-3.5 h-3.5 mr-1.5" />}
                              {msg.action.type === 'alarm' && <Clock className="w-3.5 h-3.5 mr-1.5" />}
                              {msg.action.type === 'app' && <AppWindow className="w-3.5 h-3.5 mr-1.5" />}
                              Android Intent Ready
                            </span>
                            <button
                              onClick={() => setPendingAction({
                                type: msg.action!.type,
                                title: `Execute Android Action (${msg.action!.type})`,
                                details: `Proceed with action: ${JSON.stringify(msg.action!.payload)}?`,
                                payload: msg.action!.payload
                              })}
                              className="px-3 py-1 bg-purple-600 text-white rounded-lg hover:bg-purple-500 transition font-medium"
                            >
                              Execute
                            </button>
                          </div>
                        )}
                      </div>
                      <div className={`flex items-center mt-1 space-x-2 text-[10px] text-slate-500 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                        <span>{msg.timestamp}</span>
                        {msg.role === 'assistant' && (
                          <button
                            onClick={() => speakText(msg.text)}
                            className="hover:text-purple-400 transition"
                            title="Read Aloud"
                          >
                            <Volume2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
              <div ref={messagesEndRef} />
            </div>

            <div className="p-4 bg-slate-900/80 border-t border-white/10 flex items-center space-x-2">
              <input
                type="text"
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
                placeholder="Ask Sheru in English or Telugu (తెలుగు)..."
                className="flex-1 bg-slate-950 border border-white/10 rounded-2xl px-4 py-3 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-purple-500 transition"
              />
              <button
                onClick={() => handleSendMessage()}
                disabled={!inputText.trim()}
                className={`p-3 rounded-2xl bg-gradient-to-r from-purple-600 to-blue-600 text-white shadow-lg transition ${!inputText.trim() ? 'opacity-50 cursor-not-allowed' : 'hover:opacity-90 active:scale-95'}`}
              >
                <Send className="w-5 h-5" />
              </button>
            </div>
          </div>
        );

      case 'assistant-info':
        return (
          <div className="flex flex-col h-full bg-slate-950 text-white p-6 overflow-y-auto">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center space-x-3">
                <button
                  onClick={() => setActiveTab('voice')}
                  className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-purple-300 transition"
                >
                  <ChevronRight className="w-5 h-5 rotate-180" />
                </button>
                <h2 className="text-lg font-bold bg-gradient-to-r from-purple-400 to-blue-400 bg-clip-text text-transparent">
                  Continuous Voice Conversation
                </h2>
              </div>
            </div>

            <div className="space-y-4 pb-6 text-xs text-slate-300 leading-relaxed">
              <div className="bg-slate-900/80 border border-purple-500/30 rounded-2xl p-4 space-y-2">
                <h3 className="font-semibold text-sm text-purple-300 flex items-center">
                  <Radio className="w-4 h-4 mr-2 text-purple-400" /> Automatic Silence Detection & Loop
                </h3>
                <p>
                  Sheru AI's continuous voice conversation mode uses Web Audio API frequency analysis to detect when you finish speaking, automatically process your audio with Gemini, speak the response aloud, and resume listening for your next question without requiring another tap.
                </p>
              </div>
            </div>
          </div>
        );

      case 'history':
        return (
          <div className="flex flex-col h-full bg-slate-950 text-white p-6">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center space-x-3">
                <button
                  onClick={() => setActiveTab('voice')}
                  className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-purple-300 transition"
                >
                  <ChevronRight className="w-5 h-5 rotate-180" />
                </button>
                <h2 className="text-lg font-bold bg-gradient-to-r from-purple-400 to-blue-400 bg-clip-text text-transparent">
                  Conversation History
                </h2>
              </div>
              <button
                onClick={createNewSession}
                className="px-3 py-1.5 rounded-xl bg-purple-600/20 text-purple-300 hover:bg-purple-600/30 transition text-xs font-medium flex items-center"
              >
                <Plus className="w-4 h-4 mr-1" /> New Chat
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-3">
              {sessions.map(session => (
                <div
                  key={session.id}
                  onClick={() => {
                    setCurrentSessionId(session.id);
                    setActiveTab('chat');
                  }}
                  className={`p-4 rounded-2xl border transition cursor-pointer flex items-center justify-between ${
                    session.id === currentSessionId
                      ? 'bg-purple-950/30 border-purple-500/50 shadow-lg shadow-purple-950/50'
                      : 'bg-slate-900/60 border-white/5 hover:bg-slate-900 hover:border-white/15'
                  }`}
                >
                  <div className="flex items-start space-x-3 overflow-hidden">
                    <div className="p-2.5 rounded-xl bg-purple-600/20 text-purple-300 flex-shrink-0 mt-0.5">
                      <MessageSquare className="w-4 h-4" />
                    </div>
                    <div className="truncate">
                      <h4 className="font-semibold text-sm text-white truncate">{session.title}</h4>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {session.messages.length} messages • {new Date(session.updatedAt).toLocaleDateString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center space-x-2">
                    <button
                      onClick={(e) => deleteSession(session.id, e)}
                      className="p-2 rounded-xl bg-white/5 hover:bg-red-500/20 text-slate-400 hover:text-red-400 transition"
                      title="Delete Conversation"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );

      case 'settings':
        return (
          <div className="flex flex-col h-full bg-slate-950 text-white p-6 overflow-y-auto">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center space-x-3">
                <button
                  onClick={() => setActiveTab('voice')}
                  className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-purple-300 transition"
                >
                  <ChevronRight className="w-5 h-5 rotate-180" />
                </button>
                <h2 className="text-lg font-bold bg-gradient-to-r from-purple-400 to-blue-400 bg-clip-text text-transparent">
                  Sheru AI Settings & Voice Selection
                </h2>
              </div>
            </div>

            <div className="space-y-6 pb-6">
              <div className="bg-slate-900/60 border border-white/10 rounded-2xl p-4 space-y-3">
                <h3 className="text-sm font-semibold text-purple-300 flex items-center">
                  <Sliders className="w-4 h-4 mr-2" /> Conversation Mode & Voice
                </h3>

                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="text-sm font-medium">Continuous Voice Conversation</h4>
                    <p className="text-xs text-slate-400">Automatically listen for next question after speaking</p>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.continuousMode}
                    onChange={(e) => setSettings({ ...settings, continuousMode: e.target.checked })}
                    className="w-5 h-5 accent-cyan-500 rounded cursor-pointer"
                  />
                </div>

                <div className="pt-2">
                  <label className="text-xs text-slate-400 block mb-1">Select Assistant Voice</label>
                  <select
                    value={settings.selectedVoiceURI}
                    onChange={(e) => setSettings({ ...settings, selectedVoiceURI: e.target.value })}
                    className="w-full bg-slate-950 border border-white/10 rounded-xl px-3 py-2.5 text-sm text-white focus:outline-none focus:border-purple-500"
                  >
                    {availableVoices.map(v => (
                      <option key={v.voiceURI} value={v.voiceURI}>
                        {v.name} ({v.lang}) {v.lang.includes('IN') ? '✨ [Indian Accent]' : ''}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="flex justify-between text-xs text-slate-400 mb-1 mt-3">
                    <span>Speech Speed (Natural Cadence)</span>
                    <span>{settings.voiceSpeed}x</span>
                  </div>
                  <input
                    type="range"
                    min="0.7"
                    max="1.3"
                    step="0.05"
                    value={settings.voiceSpeed}
                    onChange={(e) => setSettings({ ...settings, voiceSpeed: parseFloat(e.target.value) })}
                    className="w-full accent-purple-600 cursor-pointer"
                  />
                </div>
              </div>

              {/* Android Permissions Toggles */}
              <div className="bg-slate-900/60 border border-white/10 rounded-2xl p-4 space-y-4">
                <h3 className="text-sm font-semibold text-purple-300 flex items-center">
                  <Lock className="w-4 h-4 mr-2" /> Android Runtime Permissions
                </h3>

                {Object.entries(settings.permissions).map(([key, enabled]) => (
                  <div key={key} className="flex items-center justify-between">
                    <div>
                      <h4 className="text-sm font-medium capitalize">{key} Permission</h4>
                      <p className="text-xs text-slate-400">Required for assistant actions</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={enabled}
                      onChange={(e) => setSettings({
                        ...settings,
                        permissions: { ...settings.permissions, [key]: e.target.checked }
                      })}
                      className="w-5 h-5 accent-purple-600 rounded cursor-pointer"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        );
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-0 sm:p-4 select-none font-sans relative">
      {settings.phoneFrame ? (
        <div className="relative w-full sm:w-[412px] h-screen sm:h-[860px] bg-slate-950 sm:rounded-[48px] sm:ring-8 sm:ring-slate-800/80 sm:shadow-2xl sm:shadow-purple-950/40 flex flex-col overflow-hidden">
          <div className="h-9 bg-slate-950 flex items-center justify-between px-6 text-xs text-slate-300 select-none z-30 flex-shrink-0">
            <span className="font-medium">09:41</span>
            <div className="absolute left-1/2 transform -translate-x-1/2 top-2.5 w-4 h-4 bg-black rounded-full border border-slate-800" />
            <div className="flex items-center space-x-2 text-[11px]">
              <span>5G</span>
              <span>100%</span>
            </div>
          </div>

          <div className="flex-1 overflow-hidden flex flex-col">
            {renderContent()}
          </div>

          <div className="h-6 bg-slate-950 flex items-center justify-center pb-2 flex-shrink-0 z-30">
            <div className="w-32 h-1 bg-slate-700/60 rounded-full" />
          </div>
        </div>
      ) : (
        <div className="w-full h-screen bg-slate-950 flex flex-col overflow-hidden">
          {renderContent()}
        </div>
      )}

      {/* Android Native Confirmation Bottom Sheet Modal */}
      {pendingAction && (
        <div className="absolute inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 animate-fadeIn">
          <div className="w-full sm:max-w-md bg-slate-900 border border-purple-500/40 rounded-t-[32px] sm:rounded-3xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center space-x-3">
              <div className="p-3 rounded-2xl bg-purple-600/20 text-purple-400">
                {pendingAction.type === 'call' && <Phone className="w-6 h-6" />}
                {pendingAction.type === 'message' && <Mail className="w-6 h-6" />}
                {pendingAction.type === 'alarm' && <Clock className="w-6 h-6" />}
                {pendingAction.type === 'app' && <AppWindow className="w-6 h-6" />}
              </div>
              <div>
                <h3 className="font-bold text-base text-white">{pendingAction.title}</h3>
                <p className="text-xs text-slate-400">Android Privacy & Safety Confirmation</p>
              </div>
            </div>

            <p className="text-sm text-slate-200 bg-slate-950/60 p-3.5 rounded-xl border border-white/5">
              {pendingAction.details}
            </p>

            <div className="flex space-x-3 pt-2">
              <button
                onClick={() => setPendingAction(null)}
                className="flex-1 py-3 rounded-2xl bg-white/5 hover:bg-white/10 text-slate-300 font-medium text-sm transition"
              >
                Cancel
              </button>
              <button
                onClick={executeConfirmedAction}
                className="flex-1 py-3 rounded-2xl bg-gradient-to-r from-purple-600 to-blue-600 text-white font-medium text-sm shadow-lg shadow-purple-600/30 hover:opacity-90 transition"
              >
                Confirm & Proceed
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
